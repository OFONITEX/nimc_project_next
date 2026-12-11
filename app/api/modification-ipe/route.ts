import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedUser, getSupabaseServer } from '@/lib/supabase/server';
import { deductUserWallet } from '@/lib/supabase/wallet';

const MODIFICATION_TYPE_MAP: Array<[RegExp, string]> = [
  [/^(dob|date[\s_-]*of[\s_-]*birth)$/i, 'Date of Birth'],
  [/birth/i, 'Date of Birth'],
  [/name/i, 'Name'],
  [/address/i, 'Address'],
  [/phone|mobile|number/i, 'Phone'],
];

function normalizeModificationType(rawType: unknown): string | null {
  const str = String(rawType ?? '').trim();
  if (!str) return 'Date of Birth';
  for (const [pattern, canonical] of MODIFICATION_TYPE_MAP) {
    if (pattern.test(str)) return canonical;
  }
  return null;
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const { tracking_id, type } = body;

    const cleanId = String(tracking_id || '')
      .replace(/[^A-Za-z0-9]/g, '')
      .trim()
      .toUpperCase();

    if (!cleanId || cleanId.length !== 15) {
      return NextResponse.json(
        {
          success: false,
          error: `Tracking ID must be exactly 15 alphanumeric characters. Received: ${cleanId.length} character(s).`,
        },
        { status: 400 }
      );
    }

    const cleanType = normalizeModificationType(type);
    if (!cleanType) {
      return NextResponse.json(
        {
          success: false,
          error: 'Modification type must be Name, Address, Date of Birth or Phone.',
        },
        { status: 400 }
      );
    }

    // 1. Authenticate user
    const authUser = await getAuthenticatedUser(request);
    if (!authUser) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized. Please sign in to submit Modification IPE.' },
        { status: 401 }
      );
    }

    // 2. Pricing: Admin (brinoekanem@gmail.com) = ₦1,500, Agent = ₦2,000, Operator = ₦3,000
    const normalizedEmail = (authUser.email || '').toLowerCase().trim();
    const isAdmin =
      normalizedEmail === 'brinoekanem@gmail.com' || authUser.role === 'admin';
    const isOperator = authUser.role === 'operator';
    const isAgent = !isAdmin && (authUser.role === 'agent' || !isOperator);
    const cost = isAdmin ? 1500 : isAgent ? 2000 : 3000;

    // 3. Check wallet balance
    const supabase = getSupabaseServer();
    const { data: userProfile } = await supabase
      .from('users')
      .select('wallet_balance')
      .eq('id', authUser.id)
      .single();

    const currentBal = parseFloat(userProfile?.wallet_balance || '0');
    if (currentBal < cost) {
      return NextResponse.json(
        {
          success: false,
          error: `Insufficient wallet balance (₦${currentBal.toFixed(2)}). Modification IPE requires ₦${cost.toFixed(2)}. Please fund your wallet.`,
        },
        { status: 402 }
      );
    }

    // 4. Call Upstream AgeVerify Gateway
    const ageApiKey = process.env.AGE_VERIFY_API_KEY || 'av_live_68735df178f2441999252efebf0fdfcf';
    const targetEndpoint = 'https://ageverify.com.ng/api/v1/modification_ipe.php';

    let upstreamResJson: any = null;
    let upstreamOk = false;
    let rawText = '';
    try {
      const resp = await fetch(targetEndpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': ageApiKey,
          Authorization: `Bearer ${ageApiKey}`,
        },
        body: JSON.stringify({
          api_key: ageApiKey,
          tracking_id: cleanId,
          type: cleanType,
        }),
      });

      upstreamOk = resp.ok;
      rawText = await resp.text();
      try {
        upstreamResJson = JSON.parse(rawText);
      } catch {
        // Raw text response
      }
    } catch (netErr: any) {
      return NextResponse.json(
        {
          success: false,
          error: `Gateway connection error: ${netErr.message || 'Unable to reach Modification IPE gateway.'}`,
        },
        { status: 502 }
      );
    }

    const isSuccessful =
      upstreamOk &&
      (upstreamResJson?.status === true ||
        upstreamResJson?.status === 'true' ||
        upstreamResJson?.status === 'success' ||
        upstreamResJson?.success === true);

    // If upstream explicitly rejects request or returns non-JSON error
    if (!isSuccessful) {
      const errorMsg =
        upstreamResJson?.message ||
        upstreamResJson?.error ||
        upstreamResJson?.reply ||
        'Modification IPE submission could not be completed by gateway.';
      return NextResponse.json(
        {
          success: false,
          error: errorMsg,
          upstream: upstreamResJson,
        },
        { status: 400 }
      );
    }

    // 5. Debit user wallet upon confirmed submission
    const debitResult = await deductUserWallet(authUser.id, cost);
    if (!debitResult.success) {
      return NextResponse.json(
        {
          success: false,
          error: debitResult.error || `Failed to debit wallet ₦${cost}.`,
        },
        { status: 402 }
      );
    }

    // 6. Record in verification_history (do NOT include 'nin' column)
    const pData = upstreamResJson?.data || {};
    const reference =
      pData?.reference ||
      upstreamResJson?.reference ||
      (pData?.request_id
        ? `MODIPE-${pData.request_id}`
        : `MODIPE-${Date.now().toString(36).toUpperCase()}`);
    const statusVal = pData?.status || upstreamResJson?.status_text || 'Pending';
    const messageVal =
      upstreamResJson?.message ||
      'Modification IPE request submitted successfully';

    try {
      await supabase.from('verification_history').insert({
        user_id: authUser.id,
        user_email: authUser.email,
        service_type: 'modification_ipe',
        query_value: cleanId,
        reference: reference,
        amount_charged: cost,
        success: true,
        status: String(statusVal).toLowerCase(),
        reply: `${messageVal} [Type: ${cleanType}] Ref: ${reference}`,
        refunded: false,
        created_at: new Date().toISOString(),
      });
    } catch (dbErr) {
      console.warn('Could not record Modification IPE in verification_history:', dbErr);
    }

    return NextResponse.json({
      success: true,
      status: true,
      message: messageVal,
      data: {
        tracking_id: cleanId,
        type: cleanType,
        status: statusVal,
        reference: reference,
      },
      amount_charged: cost,
      new_balance: debitResult.new_balance,
    });
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : 'Internal server error';
    return NextResponse.json({ success: false, error: errorMsg }, { status: 500 });
  }
}

