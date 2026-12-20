// [GUARDRAIL: ipe_status_api] — Locked by guardrails.manifest.json. Run `npm run guardrails:open -- ipe_status_api` before editing.
import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedUser, getDevAdminToken, getSupabaseServer } from '@/lib/supabase/server';
import { refundUserWallet, resolveOrProvisionUserRecord } from '@/lib/supabase/wallet';
import {
  CanonicalIpeStatus,
  defaultReplyForIpeStatus,
  formatIpeReplyText,
  isNoiseIpeReply,
  mapIpeProviderStatus,
  normalizeTidForMatch,
  queryIpeProviderStatus,
  tidsMatch,
} from '@/lib/ipeReport';

function extractNinFromMatch(matched: any, replyText: string): string | null {
  if (matched?.nin && /^\d{11}$/.test(String(matched.nin).trim())) {
    return String(matched.nin).trim();
  }
  const rawAdmin = String(matched?.admin_reply || matched?.reply || '');
  if (rawAdmin.includes('=')) {
    const right = rawAdmin.split('=').slice(1).join('=').trim();
    if (/^\d{11}$/.test(right)) return right;
  }
  const m = replyText.match(/\b(\d{11})\b/);
  return m ? m[1] : null;
}

export async function POST(request: NextRequest) {
  try {
    let authUser = await getAuthenticatedUser(request);
    if (!authUser && process.env.NODE_ENV === 'development') {
      const devToken = await getDevAdminToken();
      if (devToken) {
        authUser = await getAuthenticatedUser(request, devToken);
      }
      if (!authUser) {
        const freshToken = await getDevAdminToken(true);
        if (freshToken) {
          authUser = await getAuthenticatedUser(request, freshToken);
        }
      }
    }

    if (!authUser) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized: Session expired.' },
        { status: 401 }
      );
    }

    const body = await request.json().catch(() => ({}));
    const cleanId = normalizeTidForMatch(
      body.tracking_id || body.trackingId || body.reference || ''
    );
    const reqRef = String(body.batch_id || body.reference || '').trim();

    if (!cleanId || cleanId.length < 5) {
      return NextResponse.json(
        { success: false, error: 'Valid tracking_id is required' },
        { status: 400 }
      );
    }

    const apiKey = process.env.AGE_VERIFY_API_KEY;
    if (!apiKey || apiKey.startsWith('YOUR_')) {
      return NextResponse.json(
        { success: false, error: 'AGE_VERIFY_API_KEY not configured.' },
        { status: 500 }
      );
    }

    const userRow = await resolveOrProvisionUserRecord(authUser.id, authUser.email, authUser);
    const normalizedEmail = String(authUser.email || '').toLowerCase().trim();
    const isAdmin =
      normalizedEmail === 'brinoekanem@gmail.com' ||
      String(userRow?.role || authUser.role || '').toLowerCase() === 'admin';

    const supabase = getSupabaseServer();

    // Locate the matching submission row (scoped to caller unless admin)
    const idCandidates = [cleanId];
    if (cleanId.includes('O')) idCandidates.push(cleanId.replace(/O/g, '0'));
    if (cleanId.includes('0')) idCandidates.push(cleanId.replace(/0/g, 'O'));
    const uniqueIds = Array.from(new Set(idCandidates));

    let histQuery = supabase
      .from('verification_history')
      .select('*')
      .ilike('service_type', '%ipe%')
      .not('service_type', 'ilike', '%modification%')
      .in('query_value', uniqueIds)
      .order('created_at', { ascending: false })
      .limit(20);

    if (!isAdmin) {
      const targetUid = userRow?.id || authUser.id;
      if (targetUid && normalizedEmail) {
        histQuery = histQuery.or(`user_id.eq.${targetUid},user_email.ilike.${normalizedEmail}`);
      } else if (targetUid) {
        histQuery = histQuery.eq('user_id', targetUid);
      } else if (normalizedEmail) {
        histQuery = histQuery.ilike('user_email', normalizedEmail);
      }
    }

    const { data: candidates } = await histQuery;
    const matchingRows = (candidates || []).filter(
      (r: any) => tidsMatch(r.query_value, cleanId) || tidsMatch(r.reference, cleanId)
    );
    const submission =
      (reqRef
        ? matchingRows.find((r: any) => String(r.reference || '').trim() === reqRef && !r.refunded && Number(r.amount_charged || 0) > 0)
        : null) ||
      matchingRows.find((r: any) => !r.refunded && Number(r.amount_charged || 0) > 0) ||
      matchingRows[0] ||
      null;

    const storedBatchId = reqRef || String(submission?.reference || '').trim();
    const isSpecial =
      String(body.service_mode || '').toLowerCase() === 'special' ||
      body.is_special === true ||
      /special/i.test(String(submission?.service_type || ''));

    const { matched, envelope, batchId } = await queryIpeProviderStatus({
      trackingId: cleanId,
      batchId: storedBatchId,
      isSpecial,
      apiKey,
    });

    if (matched) {
      const isProviderRefunded =
        matched.refunded === true ||
        matched.refunded === 'true' ||
        matched.refunded === 1 ||
        String(matched.status || '').toLowerCase().includes('refund');

      const canonicalStatus = mapIpeProviderStatus(matched.status, isProviderRefunded);
      const isCleared = canonicalStatus === 'cleared';
      const isFailedOrRefunded = canonicalStatus === 'failed' || canonicalStatus === 'refunded';

      const replyText = formatIpeReplyText(matched, canonicalStatus, cleanId);
      const extractedNin = extractNinFromMatch(matched, replyText);
      const downloadUrl = matched.download_url || matched.slip_url || matched.pdf_url || null;
      const firstName = matched.first_name || matched.firstname || submission?.first_name || null;
      const middleName =
        matched.middle_name || matched.middlename || submission?.middle_name || null;
      const lastName =
        matched.last_name || matched.lastname || matched.surname || submission?.last_name || null;
      const dob = matched.date_of_birth || matched.dob || submission?.date_of_birth || null;

      let refundInfo: { amount: number; new_balance?: number } | null = null;
      let finalStatus: CanonicalIpeStatus = canonicalStatus;

      if (
        isFailedOrRefunded &&
        submission &&
        !submission.refunded &&
        (submission.amount_charged || 0) > 0 &&
        submission.user_id
      ) {
        const refundAmt = Number(submission.amount_charged) || 0;
        const refundRes = await refundUserWallet(
          submission.user_id,
          refundAmt,
          `IPE Clearance Failed Refund (${cleanId})`,
          submission.user_email
        );
        if (refundRes.success) {
          finalStatus = 'refunded';
          refundInfo = { amount: refundAmt, new_balance: refundRes.new_balance };
        }
      } else if (submission?.refunded) {
        finalStatus = 'refunded';
      }

      if (submission?.id) {
        const nextRef =
          batchId &&
            !batchId.startsWith('IPE_') &&
            !batchId.startsWith('IPE-')
            ? batchId
            : submission.reference;

        const updatePayload: Record<string, any> = {
          status: finalStatus,
          reply: replyText,
          success: isCleared,
          reference: nextRef,
          first_name: firstName,
          middle_name: middleName,
          last_name: lastName,
          date_of_birth: dob,
          download_url: downloadUrl || submission.download_url || null,
        };

        if (refundInfo) {
          updatePayload.refunded = true;
          updatePayload.refunded_at = new Date().toISOString();
          updatePayload.refund_reason = replyText;
        }

        await supabase
          .from('verification_history')
          .update(updatePayload)
          .eq('id', submission.id);
      }

      return NextResponse.json({
        success: isCleared,
        status: finalStatus,
        tracking_id: cleanId,
        batch_id: batchId || storedBatchId || null,
        reply: replyText,
        nin: extractedNin,
        first_name: firstName,
        middle_name: middleName,
        last_name: lastName,
        date_of_birth: dob,
        download_url: downloadUrl,
        refund: refundInfo,
      });
    }

    // Provider returned no match yet (still indexing or throttled) — NEVER overwrite DB with "Tracking ID not found"
    const envMessage = String(envelope?.message || envelope?.error || '').trim();
    const rateLimited = /too\s*many\s*attempts|rate\s*limit/i.test(envMessage);
    const existingStatus = submission?.refunded
      ? 'refunded'
      : mapIpeProviderStatus(submission?.status || 'new', false);

    const existingReply =
      submission?.reply && !isNoiseIpeReply(submission.reply)
        ? submission.reply
        : defaultReplyForIpeStatus(existingStatus);

    return NextResponse.json({
      success: existingStatus === 'cleared',
      status: existingStatus,
      tracking_id: cleanId,
      batch_id: storedBatchId || null,
      reply: existingReply,
      download_url: submission?.download_url || null,
      rate_limited: rateLimited,
    });
  } catch (err: any) {
    console.error('IPE Status Route Error:', err);
    return NextResponse.json(
      { success: false, error: err?.message || 'IPE status check error' },
      { status: 500 }
    );
  }
}
