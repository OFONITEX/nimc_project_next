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
    const ageApiKey = process.env.AGE_VERIFY_API_KEY || 'av_live_68735df178f2441999252efebf0fdfcf';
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
      stData?.status || upstreamData?.status_text || upstreamData?.status || ''
    ).toLowerCase().trim();

    const rawMessage = String(
      stData?.reply || stData?.message || upstreamData?.message || upstreamData?.reply || ''
    ).trim();

    // Extract BVN if returned
    const retrievedBvn = String(
      stData?.bvn || stData?.bvn_number || upstreamData?.bvn || ''
    ).replace(/[^0-9]/g, '');

    const hasBvn = retrievedBvn.length === 11;

    // Determine lifecycle state
    const isSuccess =
      hasBvn ||
      rawStatus === 'completed' ||
      rawStatus === 'successful' ||
      rawStatus === 'cleared' ||
      (upstreamData?.status === true && hasBvn);

    const isExplicitlyFailed =
      rawStatus === 'failed' ||
      rawStatus === 'rejected' ||
      rawStatus === 'declined' ||
      rawStatus === 'unsuccessful' ||
      upstreamData?.refunded === true ||
      /failed|rejected|declined|not\s*found|no\s*record/i.test(rawMessage);

    let finalStatus: 'processing' | 'successful' | 'failed' = 'processing';
    let replyText = submission?.reply || 'Processing BVN retrieval request with gateway.';
    let refundDetails: { amount: number; new_balance: number; reason: string } | null = null;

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
      replyText = rawMessage ? `Failed: ${rawMessage}` : 'BVN retrieval could not be processed.';

      // Automatic Wallet Refund if not already refunded
      const targetUserId = submission?.user_id || authUser.id;
      const debitedAmount = submission?.amount_charged || 1350;
      const alreadyRefunded = submission?.refunded === true;

      if (!alreadyRefunded && debitedAmount > 0 && targetUserId) {
        const refundRes = await refundUserWallet(
          targetUserId,
          debitedAmount,
          `Refund: Failed BVN Retrieval (${cleanRef})`
        );

        if (refundRes.success && refundRes.new_balance !== undefined) {
          refundDetails = {
            amount: debitedAmount,
            new_balance: refundRes.new_balance,
            reason: rawMessage || 'Failed BVN retrieval from gateway',
          };
          replyText += ' (Wallet Refunded)';

          try {
            await supabase
              .from('verification_history')
              .update({
                status: 'failed',
                refunded: true,
                reply: replyText,
                })
              .eq('reference', cleanRef);
          } catch (err) {
            console.warn('Could not update history to failed/refunded:', err);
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
