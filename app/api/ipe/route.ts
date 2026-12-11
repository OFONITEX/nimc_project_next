import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedUser, getDevAdminToken, getSupabaseServer } from '@/lib/supabase/server';
import { deductUserWallet, resolveOrProvisionUserRecord } from '@/lib/supabase/wallet';
import {
  CanonicalIpeStatus,
  defaultReplyForIpeStatus,
  extractIpeMatchFromPayload,
  formatIpeReplyText,
  isNoiseIpeReply,
  mapIpeProviderStatus,
  normalizeTidForMatch,
  parseSpecialIpeSubmitResponse,
  queryIpeProviderStatus,
} from '@/lib/ipeReport';

function normalizeSpecialIpeType(cat: string): string | null {
  const c = String(cat || '')
    .toLowerCase()
    .replace(/[\s_-]/g, '');
  if (c.includes('abis')) return 'ready_abis';
  if (c.includes('block')) return 'blocked';
  if (c.includes('hit')) return 'hit';
  return null;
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
        { success: false, error: 'Unauthorized: Please sign in again.' },
        { status: 401 }
      );
    }

    const body = await request.json().catch(() => ({}));
    const rawTracking = body.tracking_id || body.trackingId || body.trackingNo || '';
    const cleanId = normalizeTidForMatch(rawTracking);
    const serviceMode = String(body.service_mode || body.serviceMode || 'standard').toLowerCase().trim();
    const rawCategory = String(body.category || body.clearance_type || 'Immigration Clearance').trim();

    if (!cleanId || cleanId.length < 5) {
      return NextResponse.json(
        { success: false, error: 'Invalid Tracking ID. Please enter a valid NIMC tracking ID.' },
        { status: 400 }
      );
    }

    const isModification = serviceMode === 'modification' || /\bmod\b|modification/i.test(rawCategory);
    const isSpecial =
      !isModification &&
      (serviceMode === 'special' || /hit|abis|block|special/i.test(rawCategory));

    const userRow = await resolveOrProvisionUserRecord(authUser.id, authUser.email, authUser);
    if (!userRow) {
      return NextResponse.json(
        { success: false, error: 'User wallet record not found' },
        { status: 404 }
      );
    }

    const normalizedEmail = String(authUser.email || '').toLowerCase().trim();
    const effectiveRole = String(userRow.role || authUser.role || '').toLowerCase().trim();
    const isAdmin = normalizedEmail === 'brinoekanem@gmail.com' || effectiveRole === 'admin';
    const isOperator = effectiveRole === 'operator';
    const isAgent = !isAdmin && (effectiveRole === 'agent' || !isOperator);

    // Role-based pricing preservation (Admin/Agent/Operator tiers)
    // Special IPE: Admin = ₦500, Agent = ₦1,000, Operator = ₦1,500
    let cost = isModification
      ? isAdmin
        ? 1500
        : isAgent
          ? 2000
          : 3000
      : isSpecial
        ? isAdmin
          ? 500
          : isAgent
            ? 1000
            : 1500
        : isAdmin
          ? 350
          : isAgent
            ? 600
            : 1500;

    const supabase = getSupabaseServer();

    // Free Resubmit Guarantee within 24h for Standard IPE only
    let alreadyPaid = false;
    if (!isSpecial && !isModification) {
      try {
        const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
        const { data: recentRows } = await supabase
          .from('verification_history')
          .select('id, status, amount_charged, refunded')
          .eq('user_id', userRow.id)
          .eq('query_value', cleanId)
          .in('service_type', ['ipe_clearance', 'ipe'])
          .eq('refunded', false)
          .gt('amount_charged', 0)
          .gte('created_at', since24h)
          .order('created_at', { ascending: false })
          .limit(1);

        if (recentRows && recentRows.length > 0) {
          const prevStatus = String(recentRows[0].status || '').toLowerCase();
          if (prevStatus !== 'failed' && prevStatus !== 'refunded') {
            alreadyPaid = true;
            cost = 0;
          }
        }
      } catch {
        // Non-blocking safeguard
      }
    }

    const currentBalance =
      typeof userRow.wallet_balance === 'number'
        ? userRow.wallet_balance
        : parseFloat(String(userRow.wallet_balance || '0')) || 0;

    if (cost > 0 && currentBalance < cost) {
      return NextResponse.json(
        {
          success: false,
          error: `Insufficient wallet balance (₦${currentBalance.toLocaleString()}). ${isSpecial ? 'Special IPE' : isModification ? 'Modification IPE' : 'IPE Clearance'
            } requires ₦${cost.toLocaleString()}.`,
        },
        { status: 402 }
      );
    }

    const apiKey = process.env.AGE_VERIFY_API_KEY;
    if (!apiKey || apiKey.startsWith('YOUR_')) {
      return NextResponse.json(
        { success: false, error: 'AGE_VERIFY_API_KEY is missing in environment configuration.' },
        { status: 500 }
      );
    }

    const endpoint = isModification
      ? 'https://ageverify.com.ng/api/v1/modification_ipe.php'
      : isSpecial
        ? 'https://ageverify.com.ng/api/v1/ipe_special.php'
        : 'https://ageverify.com.ng/api/v1/ipe_clearance.php';

    const specialIpeType = isSpecial ? normalizeSpecialIpeType(rawCategory) : null;
    if (isSpecial && !specialIpeType) {
      return NextResponse.json(
        { success: false, error: 'Invalid ipe_type. Use hit, ready_abis or blocked' },
        { status: 400 }
      );
    }

    const upstreamType = isSpecial
      ? specialIpeType!
      : rawCategory || 'Immigration Clearance';

    const ipePayload = isSpecial
      ? {
          api_key: apiKey,
          ipe_type: upstreamType,
          tracking_ids: [cleanId],
          tracking_id: cleanId,
        }
      : {
          api_key: apiKey,
          apiKey,
          key: apiKey,
          tracking_id: cleanId,
          trackingNo: cleanId,
          tracking_ids: [cleanId],
          ipe_type: upstreamType,
          category: upstreamType,
          type: upstreamType,
          clearance_type: upstreamType,
        };

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    let ageResp: Response;
    try {
      ageResp = await fetch(`${endpoint}?api_key=${encodeURIComponent(apiKey)}`, {
        method: 'POST',
        cache: 'no-store',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': apiKey,
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify(ipePayload),
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }

    const ageText = await ageResp.text();
    let ageResult: any = null;
    try {
      ageResult = JSON.parse(ageText);
    } catch {
      ageResult = null;
    }

    let ipeData: Record<string, any> =
      ageResult?.data && typeof ageResult.data === 'object' && !Array.isArray(ageResult.data)
        ? ageResult.data
        : {};
    let resolvedRef = String(
      ipeData.batch_id ||
        ageResult?.batch_id ||
        ipeData.reference ||
        ageResult?.reference ||
        `IPE_${Date.now()}`
    ).trim();

    if (isSpecial) {
      const parsedSpecial = parseSpecialIpeSubmitResponse(ageResult, cleanId);
      if (!ageResp.ok || !parsedSpecial.accepted) {
        return NextResponse.json(
          {
            success: false,
            skipped: Boolean(parsedSpecial.skippedReason),
            error: parsedSpecial.error || `Special IPE request rejected by provider (HTTP ${ageResp.status}).`,
          },
          { status: parsedSpecial.skippedReason ? 409 : ageResp.status >= 400 && ageResp.status < 500 ? ageResp.status : 400 }
        );
      }
      if (parsedSpecial.batchId) resolvedRef = parsedSpecial.batchId;
    } else {
      const rawMsg = String(ageResult?.message || ageResult?.reply || ageResult?.error || '').trim();
      const isRejected = /not\s*found|invalid\s*tracking|incorrect\s*tracking|no\s*record|insufficient|unauthorized|forbidden/i.test(
        rawMsg
      );

      if (!ageResp.ok || !ageResult || ageResult.status !== true || isRejected) {
        const errMsg = /not\s*found|invalid\s*tracking|incorrect\s*tracking|no\s*record/i.test(rawMsg)
          ? 'Incorrect Tracking ID: No matching enrollment record found on NIMC server. Please verify the characters on the slip.'
          : rawMsg || `IPE request rejected by provider gateway (HTTP ${ageResp.status}).`;
        return NextResponse.json(
          { success: false, error: errMsg },
          { status: ageResp.status >= 400 && ageResp.status < 500 ? ageResp.status : 400 }
        );
      }
    }

    // Only debit wallet AFTER confirmed upstream acceptance
    let newBalance = currentBalance;
    if (cost > 0) {
      const debitRes = await deductUserWallet(userRow.id, cost, authUser.email);
      if (!debitRes.success) {
        return NextResponse.json(
          { success: false, error: debitRes.error || 'Wallet debit failed' },
          { status: 400 }
        );
      }
      if (typeof debitRes.new_balance === 'number') {
        newBalance = debitRes.new_balance;
      } else {
        newBalance = Math.max(0, currentBalance - cost);
      }
    }

    // Determine exact initial job status from upstream response or 1 immediate read-only lookup
    let initialMatch = extractIpeMatchFromPayload(ageResult, cleanId, resolvedRef);
    let initialRawStatus =
      (initialMatch && typeof initialMatch.status === 'string' && initialMatch.status) ||
      (typeof ipeData.status === 'string' && ipeData.status) ||
      '';

    if (!initialRawStatus && !isModification) {
      try {
        const probe = await queryIpeProviderStatus({
          trackingId: cleanId,
          batchId: resolvedRef,
          isSpecial,
          apiKey,
        });
        if (probe.matched) {
          initialMatch = probe.matched;
          if (typeof probe.matched.status === 'string') {
            initialRawStatus = probe.matched.status;
          }
          if (probe.batchId) {
            resolvedRef = probe.batchId;
          }
        }
      } catch {
        // Fallback cleanly if provider indexing takes an extra second
      }
    }

    // Default brand-new accepted submissions to 'new' unless provider explicitly reported another state
    const initialStatus: CanonicalIpeStatus = initialRawStatus
      ? mapIpeProviderStatus(initialRawStatus, Boolean(initialMatch?.refunded))
      : 'new';

    const rawCandidateReply =
      initialMatch
        ? formatIpeReplyText(initialMatch, initialStatus, cleanId)
        : !isNoiseIpeReply(ipeData.reply || ageResult.reply)
          ? String(ipeData.reply || ageResult.reply).trim()
          : defaultReplyForIpeStatus(initialStatus);

    const firstName = initialMatch?.first_name || initialMatch?.firstname || null;
    const middleName = initialMatch?.middle_name || initialMatch?.middlename || null;
    const lastName =
      initialMatch?.last_name || initialMatch?.lastname || initialMatch?.surname || null;
    const dob = initialMatch?.date_of_birth || initialMatch?.dob || null;

    const serviceType = isModification
      ? 'ipe_modification'
      : isSpecial
        ? 'ipe_special'
        : 'ipe_clearance';

    // Insert strictly with verified verification_history columns (NO verification_type / nin columns)
    const { data: insertedRow, error: insertError } = await supabase
      .from('verification_history')
      .insert({
        user_id: userRow.id,
        user_email: normalizedEmail,
        service_type: serviceType,
        query_value: cleanId,
        first_name: firstName,
        middle_name: middleName,
        last_name: lastName,
        date_of_birth: dob,
        amount_charged: cost,
        success: initialStatus === 'cleared',
        status: initialStatus,
        reference: resolvedRef,
        reply: rawCandidateReply,
        refunded: initialStatus === 'refunded',
        created_at: new Date().toISOString(),
      })
      .select('*')
      .maybeSingle();

    if (insertError) {
      console.error('[IPE Submit] Supabase insert error:', insertError.message);
    }

    return NextResponse.json({
      success: true,
      already_paid: alreadyPaid,
      tracking_id: cleanId,
      reference: resolvedRef,
      batch_id: resolvedRef,
      status: initialStatus,
      reply: rawCandidateReply,
      amount_charged: cost,
      new_balance: newBalance,
      record: insertedRow || null,
    });
  } catch (err: any) {
    console.error('IPE Submit Route Error:', err);
    return NextResponse.json(
      { success: false, error: err?.message || 'IPE clearance submission error' },
      { status: 500 }
    );
  }
}
