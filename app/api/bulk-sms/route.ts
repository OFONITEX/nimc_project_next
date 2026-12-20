import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedUser, getDevAdminToken, getSupabaseServer } from '@/lib/supabase/server';
import { deductUserWallet, refundUserWallet, resolveOrProvisionUserRecord } from '@/lib/supabase/wallet';
import {
  MAX_SMS_RECIPIENTS,
  SMS_CHUNK_SIZE,
  SMS_PRICE_PER_PAGE,
  SmsGatewayId,
  calculateBulkSmsCost,
  calculateSmsPages,
  isValidSenderId,
  normalizeSmsGateway,
  parseSmsRecipients,
} from '@/lib/bulkSmsConfig';

export const dynamic = 'force-dynamic';

async function resolveCaller(request: NextRequest) {
  let authUser = await getAuthenticatedUser(request);
  if (!authUser && process.env.NODE_ENV === 'development') {
    const hasAuthHeader = !!(
      request.headers.get('authorization') || request.headers.get('Authorization')
    );
    if (!hasAuthHeader) {
      const devToken = await getDevAdminToken();
      if (devToken) authUser = await getAuthenticatedUser(request, devToken);
      if (!authUser) {
        const freshToken = await getDevAdminToken(true);
        if (freshToken) authUser = await getAuthenticatedUser(request, freshToken);
      }
    }
  }
  return authUser;
}

export async function GET(request: NextRequest) {
  try {
    const authUser = await resolveCaller(request);
    if (!authUser) {
      return NextResponse.json({
        success: true,
        rows: [],
        configured: Boolean(process.env.BULKSMS_API_TOKEN),
        mode: (process.env.BULKSMS_MODE || 'sandbox').toLowerCase() === 'live' ? 'live' : 'sandbox',
      });
    }

    const supabase = getSupabaseServer();
    const userEmail = (authUser.email || '').toLowerCase().trim();

    let query = supabase
      .from('verification_history')
      .select('*')
      .eq('service_type', 'bulk_sms')
      .order('created_at', { ascending: false })
      .limit(50);

    if (authUser.id && userEmail) {
      query = query.or(`user_id.eq.${authUser.id},user_email.ilike.${userEmail}`);
    } else if (authUser.id) {
      query = query.eq('user_id', authUser.id);
    } else if (userEmail) {
      query = query.ilike('user_email', userEmail);
    }

    const { data, error } = await query;
    if (error) {
      return NextResponse.json({ success: false, rows: [], error: error.message }, { status: 200 });
    }

    const rows = (data || []).filter(
      (r: any) =>
        (authUser.id && r.user_id === authUser.id) ||
        (userEmail && String(r.user_email || '').toLowerCase().trim() === userEmail)
    );

    const refs = rows.map((r: any) => String(r.reference || '').trim()).filter(Boolean);
    const detailsByRef = new Map<string, any>();
    if (refs.length > 0) {
      const { data: logRows } = await supabase
        .from('verification_logs')
        .select('error_message, nin_data')
        .in('error_message', refs);
      for (const l of logRows || []) {
        if (l.error_message && l.nin_data) {
          detailsByRef.set(String(l.error_message), l.nin_data);
        }
      }
    }

    const enriched = rows.map((r: any) => ({
      ...r,
      sms_details: detailsByRef.get(String(r.reference || '')) || null,
    }));

    return NextResponse.json(
      {
        success: true,
        rows: enriched,
        configured: Boolean(process.env.BULKSMS_API_TOKEN),
        mode: (process.env.BULKSMS_MODE || 'sandbox').toLowerCase() === 'live' ? 'live' : 'sandbox',
      },
      { headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' } }
    );
  } catch (err: any) {
    return NextResponse.json(
      { success: false, rows: [], error: err?.message || 'Failed loading Bulk SMS history' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const authUser = await resolveCaller(request);
    if (!authUser || !authUser.email) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized: Please sign in again.' },
        { status: 401 }
      );
    }

    const apiToken = String(process.env.BULKSMS_API_TOKEN || '').trim();
    const isLive = String(process.env.BULKSMS_MODE || 'sandbox').toLowerCase().trim() === 'live';
    const endpoint = isLive
      ? 'https://www.bulksmsnigeria.com/api/v2/sms'
      : 'https://www.bulksmsnigeria.com/api/sandbox/v2/sms';

    if (!apiToken) {
      return NextResponse.json(
        {
          success: false,
          error:
            'Bulk SMS gateway token is not configured yet (BULKSMS_API_TOKEN). Your wallet was not debited.',
        },
        { status: 503 }
      );
    }

    const body = await request.json().catch(() => ({}));
    const senderId = String(body.senderId || body.from || '').trim();
    const messageBody = String(body.message || body.body || '').trim();
    const gateway: SmsGatewayId = normalizeSmsGateway(body.gateway);
    const parsed = parseSmsRecipients(body.recipients ?? body.to ?? '');

    if (!isValidSenderId(senderId)) {
      return NextResponse.json(
        {
          success: false,
          error: 'Sender ID (brand name) must be 3 to 11 alphanumeric characters (max 11 chars).',
        },
        { status: 400 }
      );
    }
    if (!messageBody) {
      return NextResponse.json(
        { success: false, error: 'Please enter the SMS message text.' },
        { status: 400 }
      );
    }
    if (parsed.valid.length === 0) {
      return NextResponse.json(
        {
          success: false,
          error: 'No valid Nigerian phone numbers found. Use formats like 08031234567 or 2348031234567.',
        },
        { status: 400 }
      );
    }
    if (parsed.overLimitCount > 0) {
      return NextResponse.json(
        {
          success: false,
          error: `Maximum ${MAX_SMS_RECIPIENTS.toLocaleString()} unique recipients allowed per Bulk SMS batch.`,
        },
        { status: 400 }
      );
    }

    const pageInfo = calculateSmsPages(messageBody);
    const totalCost = calculateBulkSmsCost(parsed.valid.length, pageInfo.pages);

    const userRow = await resolveOrProvisionUserRecord(authUser.id, authUser.email, authUser);
    if (!userRow) {
      return NextResponse.json({ success: false, error: 'User wallet record not found' }, { status: 404 });
    }

    const normalizedEmail = String(authUser.email || '').toLowerCase().trim();
    const currentBalance =
      typeof userRow.wallet_balance === 'number'
        ? userRow.wallet_balance
        : parseFloat(String(userRow.wallet_balance || '0')) || 0;

    if (currentBalance < totalCost) {
      return NextResponse.json(
        {
          success: false,
          error: `Insufficient wallet balance (₦${currentBalance.toLocaleString()}). Sending ${parsed.valid.length.toLocaleString()} contact(s) × ${pageInfo.pages} page(s) at ₦${SMS_PRICE_PER_PAGE}/page requires ₦${totalCost.toLocaleString()}.`,
        },
        { status: 402 }
      );
    }

    const reference = `SMS_${Date.now().toString(36).toUpperCase()}_${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
    const debitRes = await deductUserWallet(userRow.id, totalCost, normalizedEmail);
    if (!debitRes.success) {
      return NextResponse.json(
        { success: false, error: debitRes.error || 'Wallet debit failed' },
        { status: 400 }
      );
    }
    let finalBalance =
      typeof debitRes.new_balance === 'number'
        ? debitRes.new_balance
        : Math.max(0, currentBalance - totalCost);

    const origin = request.nextUrl.origin;
    const callbackUrl = `${origin}/api/sms-webhook`;

    // Chunk safely (1,000 per HTTP call) up to provider's 10,000 max
    const chunks: string[][] = [];
    for (let i = 0; i < parsed.valid.length; i += SMS_CHUNK_SIZE) {
      chunks.push(parsed.valid.slice(i, i + SMS_CHUNK_SIZE));
    }

    let sentCount = 0;
    let failedCount = 0;
    const messageIds: string[] = [];
    const chunkErrors: string[] = [];
    const routeNotices: string[] = [];

    for (let idx = 0; idx < chunks.length; idx++) {
      const chunk = chunks[idx];
      const chunkRef = chunks.length === 1 ? reference : `${reference}_C${idx + 1}`;
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 15000);
        const reqBody: Record<string, any> = {
          from: senderId,
          to: chunk.join(','),
          body: messageBody,
          customer_reference: chunkRef,
          callback_url: callbackUrl,
        };
        // BulkSMS Nigeria live API v2 accepts gateway routing; sandbox mock validator rejects all gateway strings (BSNG-2000).
        if (isLive) {
          reqBody.gateway = gateway;
        }
        const providerResp = await fetch(endpoint, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${apiToken}`,
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify(reqBody),
          signal: controller.signal,
        });
        clearTimeout(timer);

        const providerJson = await providerResp.json().catch(() => null);
        const ok =
          providerResp.ok &&
          providerJson &&
          providerJson.error === undefined &&
          String(providerJson?.status || providerJson?.data?.status || 'success').toLowerCase() === 'success';

        if (!ok) {
          const fieldErrors = providerJson?.data?.errors
            ? Object.entries(providerJson.data.errors)
                .map(([k, v]: [string, any]) => `${k}: ${Array.isArray(v) ? v.join(', ') : String(v)}`)
                .join(' | ')
            : '';
          failedCount += chunk.length;
          chunkErrors.push(
            String(
              fieldErrors ||
                providerJson?.error?.message ||
                providerJson?.data?.message ||
                providerJson?.message ||
                `Gateway returned HTTP ${providerResp.status}`
            )
          );
        } else {
          const d = providerJson?.data || {};
          const skippedArr = Array.isArray(d.skipped_recipients) ? d.skipped_recipients : [];
          let succNum: number;
          let failNum: number;
          if (typeof d.successful === 'number') {
            succNum = d.successful;
            failNum = typeof d.failed === 'number' ? d.failed : Math.max(0, chunk.length - succNum);
          } else if (typeof d.failed === 'number') {
            failNum = d.failed;
            succNum = Math.max(0, chunk.length - failNum);
          } else if (skippedArr.length > 0) {
            failNum = Math.min(chunk.length, skippedArr.length);
            succNum = Math.max(0, chunk.length - failNum);
          } else {
            succNum = chunk.length;
            failNum = 0;
          }
          sentCount += succNum;
          failedCount += failNum;
          if (d.route_notice || providerJson?.route_notice) {
            routeNotices.push(String(d.route_notice || providerJson.route_notice));
          }
          const mid = d.batch_id || d.id || d.message_id || providerJson?.message_id || providerJson?.id;
          if (mid) messageIds.push(String(mid));
        }
      } catch (sendErr: any) {
        failedCount += chunk.length;
        chunkErrors.push(sendErr?.message || 'SMS gateway connection error');
      }
    }

    // Automatic refund for any failed chunk (or full refund if all failed)
    const refundAmount = failedCount > 0 ? calculateBulkSmsCost(failedCount, pageInfo.pages) : 0;
    const chargedNet = Math.max(0, totalCost - refundAmount);
    if (refundAmount > 0) {
      const refRes = await refundUserWallet(
        userRow.id,
        refundAmount,
        `Bulk SMS auto-refund for ${failedCount} failed recipient(s) (${reference})`,
        normalizedEmail
      ).catch(() => null);
      if (refRes && typeof (refRes as any).new_balance === 'number') {
        finalBalance = (refRes as any).new_balance;
      } else {
        finalBalance += refundAmount;
      }
    }

    const finalStatus =
      sentCount === 0 ? (refundAmount > 0 ? 'refunded' : 'failed') : failedCount > 0 ? 'partial' : 'sent';
    const replySummary =
      sentCount === 0
        ? `Bulk SMS failed (${chunkErrors[0] || 'Gateway error'}). ₦${refundAmount.toLocaleString()} refunded automatically.`
        : `Sent to ${sentCount.toLocaleString()} contact(s)${failedCount > 0 ? ` (${failedCount.toLocaleString()} failed & ₦${refundAmount.toLocaleString()} refunded)` : ''} · ${pageInfo.pages} page(s) · Sender: ${senderId} · Route: ${gateway}${routeNotices.length > 0 ? ` (${routeNotices[0]})` : ''}${isLive ? '' : ' [SANDBOX]'}`;

    const detailsPayload = {
      senderId,
      gateway,
      mode: isLive ? 'live' : 'sandbox',
      message: messageBody,
      encoding: pageInfo.encoding,
      charUnits: pageInfo.units,
      pages: pageInfo.pages,
      pricePerPage: SMS_PRICE_PER_PAGE,
      recipientCount: parsed.valid.length,
      sentCount,
      failedCount,
      duplicatesRemoved: parsed.duplicatesCount,
      invalidSkipped: parsed.invalid.length,
      totalQuoted: totalCost,
      refundAmount,
      amountCharged: chargedNet,
      messageIds,
      recipientsPreview: parsed.valid.slice(0, 500),
      recipientsTruncated: parsed.valid.length > 500,
      routeNotice: routeNotices.length > 0 ? routeNotices[0] : undefined,
      errors: chunkErrors.length > 0 ? chunkErrors : undefined,
    };

    const supabase = getSupabaseServer();
    await supabase.from('verification_logs').insert({
      nin: senderId,
      success: sentCount > 0,
      mock: !isLive,
      error_message: reference,
      operator_id: userRow.id,
      nin_data: detailsPayload,
      created_at: new Date().toISOString(),
    });

    const { data: insertedRow } = await supabase
      .from('verification_history')
      .insert({
        user_id: userRow.id,
        user_email: normalizedEmail,
        service_type: 'bulk_sms',
        query_value: `${senderId} (${parsed.valid.length})`,
        first_name: senderId,
        middle_name: `${pageInfo.pages}p`,
        last_name: `${parsed.valid.length} contacts`,
        amount_charged: chargedNet,
        success: sentCount > 0,
        status: finalStatus,
        reference,
        reply: replySummary,
        refunded: sentCount === 0 && refundAmount > 0,
        created_at: new Date().toISOString(),
      })
      .select('*')
      .maybeSingle();

    return NextResponse.json(
      {
        success: sentCount > 0,
        reference,
        status: finalStatus,
        reply: replySummary,
        sent_count: sentCount,
        failed_count: failedCount,
        refund_amount: refundAmount,
        amount_charged: chargedNet,
        new_balance: finalBalance,
        mode: isLive ? 'live' : 'sandbox',
        record: insertedRow ? { ...insertedRow, sms_details: detailsPayload } : null,
        error: sentCount === 0 ? replySummary : undefined,
      },
      { status: sentCount === 0 ? 502 : 200 }
    );
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Bulk SMS submission error' },
      { status: 500 }
    );
  }
}
