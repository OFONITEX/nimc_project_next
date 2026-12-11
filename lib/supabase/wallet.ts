import { getSupabaseServer } from './server';

export interface WalletOperationResult {
  success: boolean;
  new_balance?: number;
  error?: string;
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface ResolvedUserWallet {
  id: string;
  wallet_balance: number | string;
  full_name?: string | null;
  role?: string | null;
}

/**
 * Finds or provisions a user wallet record in public.users for verified auth accounts.
 */
export async function resolveOrProvisionUserRecord(
  userId: string,
  userEmail?: string,
  authFallback?: { id?: string; email?: string; role?: string; full_name?: string }
): Promise<ResolvedUserWallet | null> {
  const supabase = getSupabaseServer();
  const cleanId = String(userId || '').trim();
  const emailLookup = String(userEmail || (cleanId.includes('@') ? cleanId : '')).trim();

  if (cleanId && UUID_REGEX.test(cleanId)) {
    const { data: userById } = await supabase
      .from('users')
      .select('id, wallet_balance, full_name, role')
      .eq('id', cleanId)
      .maybeSingle();
    if (userById) return userById;
  }

  if (emailLookup) {
    const { data: userByEmail } = await supabase
      .from('users')
      .select('id, wallet_balance, full_name, role')
      .ilike('email', emailLookup)
      .maybeSingle();
    if (userByEmail) return userByEmail;
  }

  // Self-heal missing public.users row if the user exists in auth.users
  try {
    let authAccount: any =
      authFallback?.id && authFallback?.email
        ? {
            id: authFallback.id,
            email: authFallback.email,
            user_metadata: { role: authFallback.role, full_name: authFallback.full_name },
          }
        : null;

    if (!authAccount && cleanId && UUID_REGEX.test(cleanId)) {
      const { data: authById } = await supabase.auth.admin.getUserById(cleanId);
      authAccount = authById?.user || null;
    }

    if (!authAccount && emailLookup) {
      const targetLower = emailLookup.toLowerCase();
      for (let page = 1; ; page++) {
        const { data: listData } = await supabase.auth.admin.listUsers({ page, perPage: 1000 });
        const batch = listData?.users || [];
        authAccount =
          batch.find((u) => u.email && u.email.toLowerCase().trim() === targetLower) || null;
        if (authAccount || batch.length < 1000) break;
      }
    }

    if (authAccount?.id && authAccount?.email) {
      const normalizedEmail = authAccount.email.toLowerCase().trim();
      const metaRole = String(authAccount.user_metadata?.role || '').toLowerCase();
      const role =
        normalizedEmail === 'brinoekanem@gmail.com'
          ? 'admin'
          : metaRole === 'operator'
            ? 'operator'
            : 'agent';
      const fullName =
        authAccount.user_metadata?.full_name ||
        normalizedEmail.split('@')[0] ||
        'User';

      const { data: created } = await supabase
        .from('users')
        .upsert(
          {
            id: authAccount.id,
            email: normalizedEmail,
            full_name: fullName,
            role,
            wallet_balance: 0,
            password_hash: 'supabase_auth',
            is_active: true,
          },
          { onConflict: 'id' }
        )
        .select('id, wallet_balance, full_name')
        .maybeSingle();

      if (created) return created;

      const { data: refetched } = await supabase
        .from('users')
        .select('id, wallet_balance, full_name')
        .eq('id', authAccount.id)
        .maybeSingle();
      if (refetched) return refetched;
    }
  } catch {
    // Ignore admin lookup failure and fall through cleanly
  }

  return null;
}

/**
 * Deducts an amount from a user's wallet.
 * Uses atomic Postgres RPC 'debit_wallet' if available, otherwise performs
 * a checked database update on the users table.
 */
export async function deductUserWallet(
  userId: string,
  amount: number,
  userEmail?: string
): Promise<WalletOperationResult> {
  if (amount <= 0) {
    return { success: true };
  }

  const supabase = getSupabaseServer();
  const cleanId = String(userId || '').trim();

  // 1. Try atomic PostgreSQL RPC function if installed
  if (UUID_REGEX.test(cleanId)) {
    try {
      const { data: rpcBalance, error: rpcError } = await supabase.rpc('debit_wallet', {
        p_user_id: cleanId,
        p_amount: amount,
      });

      if (!rpcError && rpcBalance !== null && rpcBalance !== undefined) {
        return { success: true, new_balance: parseFloat(rpcBalance) };
      }
    } catch {
      // Continue to fallback
    }
  }

  // 2. Fallback: Resolve by ID, email, or auth.users self-heal, then debit atomically or directly
  try {
    const userRecord = await resolveOrProvisionUserRecord(cleanId, userEmail);

    if (!userRecord) {
      return { success: false, error: 'User wallet record not found' };
    }

    if (userRecord.id !== cleanId && UUID_REGEX.test(userRecord.id)) {
      try {
        const { data: rpcBalance, error: rpcError } = await supabase.rpc('debit_wallet', {
          p_user_id: userRecord.id,
          p_amount: amount,
        });
        if (!rpcError && rpcBalance !== null && rpcBalance !== undefined) {
          return { success: true, new_balance: parseFloat(rpcBalance) };
        }
      } catch {
        // Continue to direct fallback
      }
    }

    const currentBalance = typeof userRecord.wallet_balance === 'number'
      ? userRecord.wallet_balance
      : (parseFloat(userRecord.wallet_balance) || 0);

    if (currentBalance < amount) {
      return {
        success: false,
        error: `Insufficient wallet balance (₦${currentBalance.toLocaleString()} available, ₦${amount.toLocaleString()} required)`,
      };
    }

    const newBalance = Math.max(0, currentBalance - amount);
    const { error: updateError } = await supabase
      .from('users')
      .update({ wallet_balance: newBalance })
      .eq('id', userRecord.id);

    if (updateError) {
      return { success: false, error: updateError.message };
    }

    return { success: true, new_balance: newBalance };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Wallet deduction failed';
    return { success: false, error: msg };
  }
}

/**
 * Refunds an amount back to a user's wallet.
 * Uses atomic Postgres RPC 'credit_wallet' if available, otherwise performs
 * a checked database update on the users table.
 */
export async function refundUserWallet(
  userId: string,
  amount: number,
  reason: string,
  userEmail?: string
): Promise<WalletOperationResult> {
  if (amount <= 0) {
    return { success: true };
  }

  const supabase = getSupabaseServer();
  const cleanId = String(userId || '').trim();

  // 1. Try atomic PostgreSQL RPC function if installed
  if (UUID_REGEX.test(cleanId)) {
    try {
      const { data: rpcBalance, error: rpcError } = await supabase.rpc('credit_wallet', {
        p_user_id: cleanId,
        p_amount: amount,
      });

      if (!rpcError && rpcBalance !== null && rpcBalance !== undefined) {
        console.log(`[Wallet Refund] User ${cleanId} refunded ₦${amount} via RPC. Reason: ${reason}`);
        return { success: true, new_balance: parseFloat(rpcBalance) };
      }
    } catch {
      // Continue to fallback
    }
  }

  // 2. Fallback: Direct database credit
  try {
    const userRecord = await resolveOrProvisionUserRecord(cleanId, userEmail);

    if (!userRecord) {
      return { success: false, error: 'User wallet record not found for refund' };
    }

    if (userRecord.id !== cleanId && UUID_REGEX.test(userRecord.id)) {
      try {
        const { data: rpcBalance, error: rpcError } = await supabase.rpc('credit_wallet', {
          p_user_id: userRecord.id,
          p_amount: amount,
        });
        if (!rpcError && rpcBalance !== null && rpcBalance !== undefined) {
          console.log(`[Wallet Refund] User ${userRecord.id} refunded ₦${amount} via RPC. Reason: ${reason}`);
          return { success: true, new_balance: parseFloat(rpcBalance) };
        }
      } catch {
        // Continue to direct fallback
      }
    }

    const currentBalance = typeof userRecord.wallet_balance === 'number'
      ? userRecord.wallet_balance
      : (parseFloat(userRecord.wallet_balance) || 0);
    const newBalance = currentBalance + amount;

    const { error: updateError } = await supabase
      .from('users')
      .update({ wallet_balance: newBalance })
      .eq('id', userRecord.id);

    if (updateError) {
      return { success: false, error: updateError.message };
    }

    console.log(`[Wallet Refund] User ${userRecord.id} refunded ₦${amount} via direct update. Reason: ${reason}`);
    return { success: true, new_balance: newBalance };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Wallet refund failed';
    return { success: false, error: msg };
  }
}

