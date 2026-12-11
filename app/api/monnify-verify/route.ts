import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseServer } from '@/lib/supabase/server';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const paymentReference =
      searchParams.get('paymentReference') ||
      searchParams.get('transactionReference') ||
      searchParams.get('orderNo') ||
      '';
    const hintEmail = (searchParams.get('email') || '').replace(/[\r\n\t\f\v]/g, '').trim();
    const hintAmount = parseFloat(searchParams.get('amount') || '0');
    const isDemoReq = searchParams.get('demo') === '1';

    if (!paymentReference) {
      return NextResponse.json(
        { success: false, error: 'Missing paymentReference parameter' },
        { status: 400 }
      );
    }

    const supabase = getSupabaseServer();

    // 0. Fast-path: Check if this paymentReference is already recorded and credited in Supabase
    try {
      const { data: existingDeposit } = await supabase
        .from('deposits')
        .select('id, amount, status, user_email')
        .eq('payment_reference', paymentReference)
        .maybeSingle();

      if (existingDeposit && (existingDeposit.status === 'credited' || existingDeposit.status === 'completed')) {
        return NextResponse.json({
          success: true,
          status: 'PAID',
          paymentStatus: 'PAID',
          amountPaid: Number(existingDeposit.amount || hintAmount || 0),
          customerEmail: existingDeposit.user_email || hintEmail,
          walletCredited: true,
          message: 'Payment already verified and credited to wallet.',
        });
      }
    } catch (checkErr) {
      console.warn('Pre-check deposits table notice:', checkErr);
    }

    // Helper to credit wallet atomically in Supabase
    const creditWallet = async (amount: number, email: string, ref: string) => {
      try {
        const { data: rpcData, error: rpcError } = await supabase.rpc('credit_wallet', {
          p_amount: amount,
          p_email: email,
          p_payment_ref: ref,
          p_source: 'monnify',
        });
        if (!rpcError) {
          return { credited: true, new_balance: rpcData };
        }
        console.warn('credit_wallet RPC notice:', rpcError);
      } catch (e) {
        console.warn('credit_wallet RPC exception:', e);
      }

      // Fallback: direct users update and deposits insertion
      try {
        const { data: userRow } = await supabase
          .from('users')
          .select('id, wallet_balance')
          .ilike('email', email)
          .maybeSingle();

        if (userRow) {
          const oldBal = parseFloat(userRow.wallet_balance || '0');
          const newBal = oldBal + amount;
          await supabase.from('users').update({ wallet_balance: newBal }).eq('id', userRow.id);
          await supabase.from('deposits').insert({
            user_id: userRow.id,
            user_email: email,
            amount: amount,
            payment_channel: 'monnify',
            payment_reference: ref,
            status: 'credited',
            created_at: new Date().toISOString(),
          });
          return { credited: true, new_balance: newBal };
        }
      } catch (err) {
        console.error('Direct credit fallback exception:', err);
      }
      return { credited: false, new_balance: null };
    };

    const apiKey = (process.env.MONNIFY_API_KEY || '').trim();
    const secretKey = (process.env.MONNIFY_SECRET_KEY || '').trim();
    const isSandbox = (process.env.MONNIFY_ENV || '').toLowerCase() === 'sandbox';
    const baseUrl = isSandbox ? 'https://sandbox.monnify.com' : 'https://api.monnify.com';

    const isRealConfig =
      apiKey.length > 5 &&
      !apiKey.includes('MK_PROD_...') &&
      !apiKey.includes('MK_TEST_SAF3T9T8Y8') &&
      secretKey.length > 5;

    // Demo / test simulation
    if (isDemoReq || !isRealConfig) {
      let creditResult = null;
      if (hintEmail && hintAmount > 0) {
        creditResult = await creditWallet(hintAmount, hintEmail, paymentReference);
      }
      return NextResponse.json({
        success: true,
        isDemo: true,
        status: 'PAID',
        paymentStatus: 'PAID',
        amountPaid: hintAmount,
        customerEmail: hintEmail,
        walletCredited: creditResult?.credited || false,
        newBalance: creditResult?.new_balance ?? null,
      });
    }

    // 1. Authenticate with Monnify (strict 3s timeout)
    const basicToken = Buffer.from(`${apiKey}:${secretKey}`).toString('base64');
    let accessToken: string | null = null;
    try {
      const loginResp = await fetch(`${baseUrl}/api/v1/auth/login`, {
        method: 'POST',
        headers: {
          Authorization: `Basic ${basicToken}`,
          'Content-Type': 'application/json',
        },
        signal: AbortSignal.timeout(3000),
      });

      const loginData = await loginResp.json().catch(() => ({}));
      accessToken = loginData?.responseBody?.accessToken || null;
    } catch (e) {
      console.warn('Monnify auth login timed out during verify check');
    }

    if (!accessToken) {
      return NextResponse.json({
        success: false,
        paymentStatus: 'PENDING',
        status: 'PENDING',
        amountPaid: 0,
        customerEmail: hintEmail,
        walletCredited: false,
        message: 'Payment verification service is connecting. Please wait a moment...',
      });
    }

    const encodedRef = encodeURIComponent(paymentReference);

    // 2. Query status by paymentReference (or transactionReference) with strict 3.5s timeout
    let queryData: any = null;
    let queryRespOk = false;

    try {
      const queryResp = await fetch(`${baseUrl}/api/v2/merchant/transactions/query?paymentReference=${encodedRef}`, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        signal: AbortSignal.timeout(3500),
      });

      queryRespOk = queryResp.ok;
      queryData = await queryResp.json().catch(() => ({}));

      // Fallback query by transactionReference if paymentReference returned no result
      if (!queryData?.requestSuccessful || !queryData?.responseBody) {
        const altResp = await fetch(`${baseUrl}/api/v2/merchant/transactions/query?transactionReference=${encodedRef}`, {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
          },
          signal: AbortSignal.timeout(3500),
        });
        if (altResp.ok) {
          const altData = await altResp.json().catch(() => ({}));
          if (altData?.requestSuccessful && altData?.responseBody) {
            queryRespOk = true;
            queryData = altData;
          }
        }
      }
    } catch (queryErr) {
      console.warn('Monnify status query timeout or network notice:', queryErr);
    }

    let paymentStatus = queryData?.responseBody?.paymentStatus || 'PENDING';
    let isSuccess = queryRespOk && (paymentStatus === 'PAID' || paymentStatus === 'OVERPAID');

    // Only attempt expensive full search if explicit deepSearch=1 requested and direct query had no record
    const allowDeepSearch = searchParams.get('deepSearch') === '1';
    if (!isSuccess && allowDeepSearch && (hintEmail || paymentReference)) {
      try {
        const searchResp = await fetch(`${baseUrl}/api/v1/transactions/search?pageNo=0&pageSize=20`, {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
          },
          signal: AbortSignal.timeout(2500),
        });
        if (searchResp.ok) {
          const searchData = await searchResp.json().catch(() => ({}));
          const list = searchData?.responseBody?.content || [];
          const match = list.find((t: any) => {
            const tPay = (t.paymentReference || '').toLowerCase();
            const tTx = (t.transactionReference || '').toLowerCase();
            const qRef = paymentReference.toLowerCase();
            const tEmail = (t.customerDTO?.email || t.customer?.email || t.customerEmail || '').toLowerCase().trim();
            const tAmount = parseFloat(t.amountPaid || t.amount || '0');

            if (qRef && (tPay === qRef || tTx === qRef)) return true;
            if (hintEmail && tEmail === hintEmail.toLowerCase()) {
              if (hintAmount > 0) return Math.abs(tAmount - hintAmount) < 1;
              return true;
            }
            return false;
          });

          if (match) {
            queryData = { responseBody: match };
            paymentStatus = match.paymentStatus || 'PENDING';
            isSuccess = paymentStatus === 'PAID' || paymentStatus === 'OVERPAID' || paymentStatus === 'PARTIALLY_PAID';
          }
        }
      } catch (searchErr) {
        console.warn('Verify API search fallback notice:', searchErr);
      }
    }

    const effectivePaymentRef = queryData?.responseBody?.paymentReference || queryData?.responseBody?.transactionReference || paymentReference;
    const amountPaid = parseFloat(queryData?.responseBody?.amountPaid || queryData?.responseBody?.settlementAmount || queryData?.responseBody?.amount || '0');
    const monnifyEmail = (queryData?.responseBody?.customerDTO?.email || queryData?.responseBody?.customer?.email || queryData?.responseBody?.customerEmail || '').trim();
    const creditEmail = monnifyEmail || hintEmail;

    let creditResult = null;
    if (isSuccess && creditEmail && amountPaid > 0) {
      creditResult = await creditWallet(amountPaid, creditEmail, effectivePaymentRef);
    }

    return NextResponse.json({
      success: isSuccess,
      paymentStatus: paymentStatus,
      status: paymentStatus,
      amountPaid: amountPaid,
      customerEmail: creditEmail,
      walletCredited: creditResult?.credited || false,
      newBalance: creditResult?.new_balance ?? null,
      message: isSuccess ? 'Payment verified successfully.' : 'Payment is pending or unconfirmed.',
    });
  } catch (err: any) {
    console.error('Monnify verify route error:', err);
    return NextResponse.json(
      { success: false, error: err.message || 'Server error verifying payment.' },
      { status: 500 }
    );
  }
}

