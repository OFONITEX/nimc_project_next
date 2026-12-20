import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedUser, getDevAdminToken, getSupabaseServer } from '@/lib/supabase/server';
import { resolveOrProvisionUserRecord } from '@/lib/supabase/wallet';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    let authUser = await getAuthenticatedUser(request);
    if (!authUser && process.env.NODE_ENV === 'development') {
      const hasAuthHeader = !!(
        request.headers.get('authorization') || request.headers.get('Authorization')
      );
      if (!hasAuthHeader) {
        const devToken = await getDevAdminToken();
        if (devToken) authUser = await getAuthenticatedUser(request, devToken);
      }
    }
    if (!authUser || !authUser.email) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }

    const supabase = getSupabaseServer();
    let { data: profile } = await supabase
      .from('users')
      .select('id, email, full_name, role, wallet_balance, agent_nin_price, agent_bvn_price, monnify_account_number, monnify_bank_name, monnify_account_reference, kyc_status, created_at')
      .eq('id', authUser.id)
      .maybeSingle();

    if (!profile && authUser.email) {
      const { data: emailProfile } = await supabase
        .from('users')
        .select('id, email, full_name, role, wallet_balance, agent_nin_price, agent_bvn_price, monnify_account_number, monnify_bank_name, monnify_account_reference, kyc_status, created_at')
        .ilike('email', authUser.email.trim())
        .maybeSingle();
      profile = emailProfile || null;
    }

    if (!profile) {
      await resolveOrProvisionUserRecord(authUser.id, authUser.email, authUser);
      const { data: provisioned } = await supabase
        .from('users')
        .select('id, email, full_name, role, wallet_balance, agent_nin_price, agent_bvn_price, monnify_account_number, monnify_bank_name, monnify_account_reference, kyc_status, created_at')
        .ilike('email', authUser.email.trim())
        .maybeSingle();
      profile = provisioned || null;
    }

    return NextResponse.json(
      {
        success: true,
        user: profile || {
          id: authUser.id,
          email: authUser.email,
          full_name: authUser.full_name || authUser.email,
          role: authUser.role || (authUser.email.toLowerCase().trim() === 'brinoekanem@gmail.com' ? 'admin' : 'agent'),
          wallet_balance: authUser.wallet_balance || 0,
          agent_nin_price: authUser.agent_nin_price,
          agent_bvn_price: authUser.agent_bvn_price,
        },
      },
      { headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' } }
    );
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
