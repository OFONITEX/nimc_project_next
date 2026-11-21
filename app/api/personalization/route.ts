import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedUser, getSupabaseServer, getDevAdminToken } from '@/lib/supabase/server';
import { deductUserWallet } from '@/lib/supabase/wallet';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    let authHeader = request.headers.get('Authorization') || request.headers.get('authorization') || '';
    const cookie = request.headers.get('cookie') || '';

    if (!authHeader) {
      const devToken = await getDevAdminToken();
      if (devToken) authHeader = devToken;
    }

    const customKey = process.env.AGE_VERIFY_API_KEY;
    const hasCustomKey = customKey && !customKey.startsWith('YOUR_') && customKey !== 'av_live_68735df178f2441999252efebf0fdfcf';

    if (!hasCustomKey) {
      try {
        const proxyRes = await fetch('https://myninverify.com/api/personalization', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(authHeader ? { Authorization: authHeader } : {}),
            ...(cookie ? { cookie } : {}),
          },
          body: JSON.stringify(body),
        });

        const proxyData = await proxyRes.json().catch(() => null);
        if (proxyData) {
          return NextResponse.json(proxyData, { status: proxyRes.status });
        }
      } catch (proxyErr) {
        console.warn('Proxy to myninverify.com/api/personalization failed, falling back to direct:', proxyErr);
      }
    }

    const { tracking_id, slip_type } = body;

    const cleanTracking = String(tracking_id || '')
      .replace(/[^A-Za-z0-9]/g, '')
      .trim()
      .toUpperCase();

    if (!cleanTracking || cleanTracking.length < 5) {
      return NextResponse.json(
        { success: false, error: 'Valid 15-character Tracking ID is required for personalization.' },
        { status: 400 }
      );
    }

    // 1. Authenticate user
    const authUser = await getAuthenticatedUser(request);
    if (!authUser || !authUser.email) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized access. Valid session login token is required.' },
        { status: 401 }
      );
    }

    // 2. Role-based pricing: Admin ₦150, Agent ₦300, Operator ₦1,000
    const normalizedEmail = (authUser.email || '').toLowerCase().trim();
    const isAdmin = normalizedEmail === 'brinoekanem@gmail.com' || authUser.role === 'admin';
    const isAgent = !isAdmin && authUser.role === 'agent';
    const cost = isAdmin ? 150 : (isAgent ? 300 : 1000);

    const targetSlip = String(slip_type || 'premium').toLowerCase();

    // 3. Check user wallet balance
    const supabase = getSupabaseServer();
    const { data: userProfile } = await supabase
      .from('users')
      .select('id, wallet_balance')
      .eq('id', authUser.id)
      .single();

    const currentBal = parseFloat(userProfile?.wallet_balance || '0');
    if (currentBal < cost) {
      return NextResponse.json(
        {
          success: false,
          error: `Insufficient wallet balance (₦${currentBal.toFixed(2)}). Personalization requires ₦${cost.toFixed(2)}. Please fund your wallet.`,
        },
        { status: 200 }
      );
    }

    // 4. Always call upstream AgeVerify gateway (every submission, including re-submissions, debits upstream)
    const ageApiKey = process.env.AGE_VERIFY_API_KEY || 'av_live_68735df178f2441999252efebf0fdfcf';
    const ageHeaders = {
      'Content-Type': 'application/json',
      'x-api-key': ageApiKey,
      Authorization: `Bearer ${ageApiKey}`,
    };

    let ageResult: any = {};
    try {
      const ageResp = await fetch('https://ageverify.com.ng/api/v1/personalization.php', {
        method: 'POST',
        headers: ageHeaders,
        body: JSON.stringify({
          api_key: ageApiKey,
          apiKey: ageApiKey,
          key: ageApiKey,
          tracking_id: cleanTracking,
          trackingNo: cleanTracking,
          slip_type: targetSlip,
        }),
      });
      const ageText = await ageResp.text();
      try { ageResult = JSON.parse(ageText); } catch {}
    } catch (e: any) {
      console.warn('AgeVerify upstream fetch exception:', e);
    }

    const rawMsg = String(ageResult.message || ageResult.reply || ageResult.error || '').trim();
    const isNotFound = /not\s*found|invalid\s*tracking|incorrect\s*tracking|no\s*record/i.test(rawMsg);
    const isAlreadySubmitted = /already\s*submitted|already\s*exists|already\s*registered/i.test(rawMsg);

    // Hard reject only genuinely invalid tracking IDs
    if (isNotFound) {
      return NextResponse.json(
        { success: false, error: 'Incorrect Tracking ID: No matching enrollment record found on NIMC server. Please verify the characters on the slip.' },
        { status: 200 }
      );
    }

    // If upstream says "already submitted" or no status returned (non-first-time), treat as valid re-submission
    // and try to fetch citizen data via the free status endpoint
    let citizenData: any = null;
    if (isAlreadySubmitted || (!ageResult.status && !isNotFound)) {
      try {
        const stResp = await fetch('https://ageverify.com.ng/api/v1/personalization_status.php', {
          method: 'POST',
          headers: ageHeaders,
          body: JSON.stringify({
            api_key: ageApiKey,
            apiKey: ageApiKey,
            key: ageApiKey,
            tracking_id: cleanTracking,
            trackingNo: cleanTracking,
            tracking_no: cleanTracking,
            reference: cleanTracking,
          }),
        });
        const stJson = await stResp.json().catch(() => null);
        if (stJson) {
          citizenData = Array.isArray(stJson.data) ? stJson.data[0] : (stJson.data || null);
        }
      } catch (e) {
        console.warn('Status fetch for re-submitted tracking ID exception:', e);
      }
    }

    // If truly no valid response from upstream and not a known re-submission, block it
    const isInvalidKey = /invalid.*key|unauthorized/i.test(rawMsg);
    if (!ageResult.status && !isAlreadySubmitted && !citizenData) {
      return NextResponse.json(
        {
          success: false,
          error: isInvalidKey
            ? 'Verification Gateway API key is invalid or inactive. Please configure a valid AGE_VERIFY_API_KEY.'
            : rawMsg || 'Personalization submission failed. Please try again.',
        },
        { status: 200 }
      );
    }

    // 5. Deduct local portal wallet (always, for every submission including re-submissions)
    const debitResult = await deductUserWallet(authUser.id, cost);
    if (!debitResult.success) {
      return NextResponse.json(
        { success: false, error: debitResult.error || `Insufficient wallet balance (₦${currentBal.toFixed(2)}).` },
        { status: 200 }
      );
    }

    const pData = ageResult.data || {};
    const finalPId = pData.personalization_id || 'PER_' + Date.now();

    // 6. Record to verification_history (always creates a new independent entry per submission)
    await supabase.from('verification_history').insert({
      user_id: authUser.id,
      user_email: authUser.email,
      service_type: `personalization_${targetSlip}`,
      query_value: cleanTracking,
      first_name: citizenData?.firstName || citizenData?.first_name || null,
      middle_name: citizenData?.middleName || citizenData?.middle_name || null,
      last_name: citizenData?.lastName || citizenData?.surname || citizenData?.last_name || null,
      date_of_birth: citizenData?.dateOfBirth || citizenData?.birthDate || null,
      gender: citizenData?.gender === 'Female' ? 'F' : (citizenData?.gender === 'Male' ? 'M' : (citizenData?.gender || null)),
      amount_charged: cost,
      success: true,
      status: citizenData ? 'completed' : (isAlreadySubmitted ? 'completed' : 'pending'),
      reference: finalPId,
      reply: pData.provider_message || ageResult.message || 'Submitted successfully',
    });

    return NextResponse.json({
      success: true,
      personalization_id: finalPId,
      tracking_id: pData.tracking_id || cleanTracking,
      category: pData.category || 'Adult',
      slip_type: pData.slip_type || targetSlip,
      status: citizenData ? 'completed' : (isAlreadySubmitted ? 'completed' : (pData.status || 'submitted')),
      provider_message: pData.provider_message || ageResult.message || 'Submitted successfully',
      amount_charged: cost,
      new_balance: debitResult.new_balance,
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: 'Personalization API error: ' + (err.message || String(err)) },
      { status: 500 }
    );
  }
}
