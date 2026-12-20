// [GUARDRAIL: verification_status_api] — Locked by guardrails.manifest.json. Run `npm run guardrails:open -- verification_status_api` before editing.
import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedUser, getSupabaseServer } from '@/lib/supabase/server';
import { refundUserWallet } from '@/lib/supabase/wallet';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const { reference } = body;

    const cleanRef = String(reference || '').trim();
    if (!cleanRef) {
      return NextResponse.json(
        { success: false, error: 'Reference code is required for BVN retrieval status check.' },
        { status: 400 }
      );
    }

    const authUser = await getAuthenticatedUser(request);
    if (!authUser || !authUser.email) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized. Valid login session is required.' },
        { status: 401 }
      );
    }

    const supabase = getSupabaseServer();

    // 1. Locate original record in verification_history
    const { data: historyItems } = await supabase
      .from('verification_history')
      .select('*')
      .or(`reference.eq.${cleanRef},query_value.ilike.%${cleanRef}%`)
      .order('created_at', { ascending: false })
      .limit(1);

    const submission = historyItems && historyItems.length > 0 ? historyItems[0] : null;

    // 2. Query upstream Live Gateway
    const ageApiKey = process.env.AGE_VERIFY_API_KEY || '';
    const statusUrls = [
      'https://ageverify.com.ng/api/v1/bvn_retrieval_status.php',
      'https://ageverify.com.ng/api/v1/bvn_status.php',
    ];

    let upstreamData: any = null;
    let isGatewayConnected = false;

    for (const url of statusUrls) {
      try {
        const resp = await fetch(url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-api-key': ageApiKey,
            Authorization: `Bearer ${ageApiKey}`,
          },
          body: JSON.stringify({
            api_key: ageApiKey,
            reference: cleanRef,
          }),
        });

        const text = await resp.text();
        try {
          const parsed = JSON.parse(text);
          if (parsed && (parsed.status !== undefined || parsed.data || parsed.message)) {
            upstreamData = parsed;
            isGatewayConnected = true;
            break;
          }
        } catch {}
      } catch (e) {
        console.warn(`Upstream error on ${url}:`, e);
      }
    }

    const stData = upstreamData?.data || {};
    const rawStatus = String(
      stData?.status || upstreamData?.status_text || ''
    ).toLowerCase().trim();

    const isGenericWrapper = (msg: string) =>
      /^(request\s*found|status\s*retrieved|record\s*found|ok|success)$/i.test(msg.trim());

    const rawMessage = String(
      [stData?.reply, stData?.message, stData?.admin_note, upstreamData?.message, upstreamData?.reply]
        .find((m) => typeof m === 'string' && m.trim() && !isGenericWrapper(m)) || ''
    ).trim();

    // Extract BVN if returned
    const retrievedBvn = String(
      stData?.bvn || stData?.bvn_number || upstreamData?.bvn || ''
    ).replace(/[^0-9]/g, '');

    const hasBvn = retrievedBvn.length === 11;

    const isProviderRefunded =
      stData?.refunded === true ||
      stData?.refunded === 1 ||
      stData?.refunded === '1' ||
      stData?.refunded === 'true' ||
      upstreamData?.refunded === true ||
      upstreamData?.refunded === 1 ||
      upstreamData?.refunded === '1' ||
      upstreamData?.refunded === 'true';

    // Determine lifecycle state (check failure/not_found before inferring completion)
    const isExplicitlyFailed =
      !hasBvn &&
      (rawStatus === 'failed' ||
        rawStatus === 'rejected' ||
        rawStatus === 'declined' ||
        rawStatus === 'unsuccessful' ||
        rawStatus === 'not_found' ||
        rawStatus === 'not found' ||
        rawStatus === 'cancelled' ||
        rawStatus === 'canceled' ||
        isProviderRefunded ||
        /failed|rejected|declined|unsuccessful|not\s*found|no\s*(bvn\s*)?record/i.test(rawMessage));

    const isSuccess =
      hasBvn ||
      (!isExplicitlyFailed &&
        (rawStatus === 'completed' || rawStatus === 'successful' || rawStatus === 'cleared'));

    let finalStatus: 'processing' | 'successful' | 'failed' = 'processing';
    let replyText = submission?.reply || 'Processing BVN retrieval request with gateway.';
    let refundDetails: {
      refunded: boolean;
      already_refunded?: boolean;
      amount: number;
      new_balance?: number;
      reason: string;
    } | null = null;

    if (isSuccess) {
      finalStatus = 'successful';
      replyText = hasBvn ? `BVN: ${retrievedBvn}` : 'BVN retrieval completed successfully.';

      // Update record in database
      try {
        await supabase
          .from('verification_history')
          .update({
            status: 'successful',
            reply: replyText,
          })
          .eq('reference', cleanRef);
      } catch (err) {
        console.warn('Could not update history to successful:', err);
      }
    } else if (isExplicitlyFailed && isGatewayConnected) {
      finalStatus = 'failed';
      replyText = rawMessage ? `Failed: ${rawMessage}` : 'No BVN record found for the submitted details.';

      // Automatic Wallet Refund if submission exists and is not already refunded
      const targetUserId = submission?.user_id;
      const targetEmail = String(submission?.user_email || authUser.email || '').trim().toLowerCase();
      const debitedAmount = Number(submission?.amount_charged || 0);
      const alreadyRefunded = submission?.refunded === true;

      if (submission && !alreadyRefunded && debitedAmount > 0 && (targetEmail || targetUserId)) {
        const paymentRef = `REFUND_BVR_${cleanRef}`;
        let credited = false;
        let dupRefund = false;
        let newBal: number | undefined = undefined;

        if (targetEmail) {
          const { data: rpcRes, error: rpcErr } = await supabase.rpc('credit_wallet', {
            p_email: targetEmail,
            p_amount: debitedAmount,
            p_payment_ref: paymentRef,
            p_source: `Refund: Failed BVN Retrieval (${cleanRef})`,
          });

          if (!rpcErr && rpcRes) {
            if (rpcRes.credited) {
              credited = true;
              newBal = Number(rpcRes.new_balance);
            } else if (rpcRes.reason === 'duplicate_payment_ref') {
              dupRefund = true;
              newBal = Number(rpcRes.new_balance);
            }
          }
        }

        if (!credited && !dupRefund && targetUserId) {
          const refundRes = await refundUserWallet(
            targetUserId,
            debitedAmount,
            `Refund: Failed BVN Retrieval (${cleanRef})`,
            targetEmail || undefined
          );
          if (refundRes.success && refundRes.new_balance !== undefined) {
            credited = true;
            newBal = refundRes.new_balance;
          }
        }

        if (credited || dupRefund) {
          refundDetails = {
            refunded: true,
            ...(dupRefund ? { already_refunded: true } : {}),
            amount: debitedAmount,
            new_balance: newBal,
            reason: rawMessage || rawStatus || 'Failed BVN retrieval from gateway',
          };
          replyText = dupRefund
            ? `${replyText} (₦${debitedAmount.toLocaleString()} was previously refunded to your wallet.)`
            : `${replyText} (₦${debitedAmount.toLocaleString()} has been automatically refunded to your wallet.)`;

          try {
            await supabase
              .from('verification_history')
              .update({
                status: 'refunded',
                refunded: true,
                refunded_at: new Date().toISOString(),
                refund_reason: rawMessage || rawStatus || 'Failed BVN Retrieval',
                reply: replyText,
              })
              .eq('reference', cleanRef);
          } catch (err) {
            console.warn('Could not update history to refunded:', err);
          }
        }
      }
    } else {
      // Still in progress / pending
      finalStatus = 'processing';
      replyText = 'Processing BVN retrieval with gateway. Please check back shortly.';
    }

    return NextResponse.json({
      success: true,
      reference: cleanRef,
      status: finalStatus.toUpperCase(),
      bvn: hasBvn ? retrievedBvn : null,
      reply: replyText,
      refund: refundDetails,
      upstream: upstreamData,
    });
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : 'Internal server error';
    return NextResponse.json({ success: false, error: errorMsg }, { status: 500 });
  }
}
