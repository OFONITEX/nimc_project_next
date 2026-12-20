// [GUARDRAIL: verification_status_api] — Locked by guardrails.manifest.json. Run `npm run guardrails:open -- verification_status_api` before editing.
import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseServer } from '@/lib/supabase/server';

function maskAndProxyUrl(rawUrl: string | null | undefined, trackingId?: string): string | null {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('/api/download-pdf') || trimmed.includes('/api/download-pdf')) {
    return trimmed;
  }
  const trackingParam = trackingId ? `&tracking_id=${encodeURIComponent(trackingId)}` : '';
  return `/api/download-pdf?url=${encodeURIComponent(trimmed)}${trackingParam}`;
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const { tracking_id, reference } = body;
    const cleanTracking = String(tracking_id || reference || '')
      .replace(/[^A-Za-z0-9]/g, '')
      .trim()
      .toUpperCase();

    if (!cleanTracking) {
      return NextResponse.json(
        { success: false, error: 'Tracking ID is required for personalization status.' },
        { status: 400 }
      );
    }

    const supabase = getSupabaseServer();

    // 1. Locate original record in verification_history
    const { data: historyItems } = await supabase
      .from('verification_history')
      .select('*')
      .or(`query_value.eq.${cleanTracking},reference.eq.${cleanTracking}`)
      .order('created_at', { ascending: false })
      .limit(1);

    const existingRecord = historyItems && historyItems.length > 0 ? historyItems[0] : null;

    // 2. Query upstream Live Gateway directly with V2 priority (free status check)
    const ageApiKey = process.env.AGE_VERIFY_API_KEY || '';
    const statusEndpoints = [
      'https://ageverify.com.ng/api/v2/personalization_status.php',
      'https://ageverify.com.ng/api/v1/personalization_status.php',
      'https://ageverify.com.ng/developer/api/ageverify/personalization_status.php',
    ];

    const reqBody = {
      api_key: ageApiKey,
      apiKey: ageApiKey,
      key: ageApiKey,
      tracking_id: cleanTracking,
      trackingNo: cleanTracking,
      tracking_no: cleanTracking,
      reference: cleanTracking,
    };

    let ageResult: any = null;

    if (ageApiKey) {
      for (const endpoint of statusEndpoints) {
        try {
          const controller = new AbortController();
          const timeoutId = setTimeout(() => controller.abort(), 8000);

          const resp = await fetch(endpoint, {
            method: 'POST',
            cache: 'no-store',
            headers: {
              'Content-Type': 'application/json',
              'x-api-key': ageApiKey,
              Authorization: `Bearer ${ageApiKey}`,
            },
            body: JSON.stringify(reqBody),
            signal: controller.signal,
          });

          const text = await resp.text();
          clearTimeout(timeoutId);
          try {
            const parsed = JSON.parse(text);
            if (parsed && (parsed.status !== undefined || parsed.success !== undefined || parsed.data !== undefined)) {
              ageResult = parsed;
              const d = Array.isArray(parsed.data) ? parsed.data[0] : parsed.data;
              if (d && (d.status || d.download_url || d.firstName || d.id)) {
                break;
              }
              if (parsed.status === false && /not\s*found/i.test(String(parsed.message || ''))) {
                break;
              }
            }
          } catch (parseErr) {
            console.warn('personalization-status JSON parse error:', endpoint, resp.status, text.slice(0, 200));
          }
        } catch (endpointErr: any) {
          const errCode = endpointErr?.cause?.code || endpointErr?.code || '';
          console.warn('personalization-status upstream fetch error:', endpoint, errCode || endpointErr?.message || endpointErr);
          // All endpoints share ageverify.com.ng host; fail fast on connect timeout instead of stalling 24s+
          if (errCode === 'UND_ERR_CONNECT_TIMEOUT' || endpointErr?.name === 'AbortError') {
            break;
          }
        }
      }
    }

    let finalDlUrl: string | null = null;
    let currentStatus = existingRecord?.status || 'pending';
    let statusMsg = existingRecord?.reply || 'Personalization is being processed.';
    let citizenData: any = null;

    if (ageResult) {
      const stData = Array.isArray(ageResult.data) ? (ageResult.data[0] || {}) : (ageResult.data || {});
      const innerData = (stData.data && !Array.isArray(stData.data)) ? stData.data : {};

      const rawDlUrl =
        stData.download_url ||
        stData.pdf_url ||
        stData.slip_url ||
        innerData.download_url ||
        innerData.pdf_url ||
        innerData.slip_url ||
        ageResult.download_url ||
        ageResult.pdf_url ||
        ageResult.slip_url ||
        null;

      if (rawDlUrl) {
        finalDlUrl = maskAndProxyUrl(rawDlUrl, cleanTracking);
      }

      // Evaluate JOB-LEVEL status fields ONLY (never treat outer API envelope status===true or
      // "Status retrieved successfully" as personalization completion!)
      const jobStatus = String(stData.status || innerData.status || '').trim().toLowerCase();
      const jobMessage = String(
        stData.message || innerData.message || stData.reply || innerData.reply || stData.submit_message || ''
      ).trim();
      const envelopeMessage = String(ageResult.message || ageResult.reply || ageResult.error || '').trim();

      const jobCombinedText = [
        jobStatus,
        stData.clearance_status,
        jobMessage,
        innerData.status,
      ]
        .filter(Boolean)
        .map((s) => String(s).toLowerCase())
        .join(' ');

      const isPersonalized = stData.personalized === true || innerData.personalized === true;
      const hasCitizenIdentity = !!(stData.firstName || innerData.firstName || stData.first_name || innerData.first_name);

      const isAbis = /\b(ready\s*for\s*abis|abis)\b/i.test(jobCombinedText);
      const isIpe =
        isAbis ||
        jobStatus === 'ipe' ||
        /\b(ipe|invalid\s*phone|clearance\s*required|requires?\s*ipe)\b/i.test(jobCombinedText) ||
        (jobStatus === 'failed' && /\bipe\b/i.test(envelopeMessage));

      const isExplicitPending =
        !isPersonalized &&
        !finalDlUrl &&
        ['pending', 'new', 'queued', 'submitted'].includes(jobStatus);

      const isExplicitProcessing =
        !isPersonalized &&
        !finalDlUrl &&
        ['processing', 'in_progress', 'in-progress', 'review', 'treating'].includes(jobStatus);

      const isExplicitSuccess =
        !isIpe &&
        (isPersonalized ||
          !!finalDlUrl ||
          hasCitizenIdentity ||
          ['completed', 'successful', 'success', 'cleared', 'approved', 'done'].includes(jobStatus));

      const isExplicitFailed =
        !isIpe &&
        !isExplicitSuccess &&
        ['failed', 'rejected', 'declined', 'cancelled', 'canceled', 'error'].includes(jobStatus);

      const isNotFound =
        !isIpe &&
        !isExplicitSuccess &&
        !isExplicitProcessing &&
        !isExplicitPending &&
        ageResult.status === false &&
        /not\s*found|invalid\s*tracking|incorrect\s*tracking|no\s*record/i.test(envelopeMessage);

      if (isIpe) {
        currentStatus = 'ipe';
        statusMsg = jobMessage || envelopeMessage || 'Record requires IPE Clearance.';
      } else if (isExplicitSuccess) {
        currentStatus = 'completed';
        statusMsg = jobMessage || 'Personalization completed successfully.';
      } else if (isExplicitProcessing) {
        currentStatus = 'processing';
        statusMsg = jobMessage || 'Personalization request is being processed.';
      } else if (isExplicitPending) {
        currentStatus = jobStatus === 'new' ? 'new' : 'pending';
        statusMsg = jobMessage || 'Personalization request is pending.';
      } else if (isExplicitFailed || isNotFound) {
        currentStatus = 'failed';
        statusMsg = isNotFound
          ? 'Tracking ID not found on provider gateway.'
          : (jobMessage || envelopeMessage || 'Personalization request failed.');
      } else if (stData.id) {
        currentStatus = 'processing';
        statusMsg = jobMessage || 'Personalization request is being processed.';
      }

      // Normalize gender to strictly 'M' or 'F'
      const rawG = String(
        stData.gender || innerData.gender || stData.sex || innerData.sex || existingRecord?.gender || ''
      )
        .trim()
        .toUpperCase();
      let mappedGender = '';
      if (rawG === 'M' || rawG === 'MALE' || rawG.startsWith('M')) {
        mappedGender = 'M';
      } else if (rawG === 'F' || rawG === 'FEMALE' || rawG.startsWith('F')) {
        mappedGender = 'F';
      }

      const photoVal = stData.photo || innerData.photo || existingRecord?.photo_data || '';

      citizenData = {
        firstName: stData.firstName || innerData.firstName || stData.first_name || innerData.first_name || existingRecord?.first_name || '',
        middleName: stData.middleName || innerData.middleName || stData.middle_name || innerData.middle_name || existingRecord?.middle_name || '',
        lastName: stData.lastName || innerData.lastName || stData.surname || innerData.surname || stData.last_name || innerData.last_name || existingRecord?.last_name || '',
        dateOfBirth: stData.dateOfBirth || innerData.dateOfBirth || stData.birthDate || innerData.birthDate || existingRecord?.date_of_birth || '',
        gender: mappedGender,
        idNumber: stData.idNumber || stData.nin || innerData.idNumber || innerData.nin || '',
        photo: photoVal,
        download_url: finalDlUrl || existingRecord?.download_url || null,
        slip_type: stData.slip_type || innerData.slip_type || null,
      };

      if (citizenData.idNumber && !statusMsg.includes(citizenData.idNumber)) {
        statusMsg = `${statusMsg} NIN: ${citizenData.idNumber}`.trim();
      }
    } else if (existingRecord) {
      const stat = String(existingRecord.status || '').toLowerCase();
      if (stat === 'completed' || stat === 'successful' || (existingRecord.download_url && existingRecord.first_name)) {
        currentStatus = 'completed';
      } else if (stat === 'ipe') {
        currentStatus = 'ipe';
      } else if (stat === 'failed') {
        currentStatus = 'failed';
      } else if (stat === 'processing' || stat === 'pending' || stat === 'new') {
        currentStatus = stat;
      }

      finalDlUrl = existingRecord.download_url || null;

      const exG = String(existingRecord.gender || '').trim().toUpperCase();
      let fallbackGender = '';
      if (exG === 'M' || exG === 'MALE' || exG.startsWith('M')) fallbackGender = 'M';
      else if (exG === 'F' || exG === 'FEMALE' || exG.startsWith('F')) fallbackGender = 'F';

      citizenData = {
        firstName: existingRecord.first_name || '',
        middleName: existingRecord.middle_name || '',
        lastName: existingRecord.last_name || '',
        dateOfBirth: existingRecord.date_of_birth || '',
        gender: fallbackGender,
        idNumber: existingRecord.reply?.match(/NIN:\s*(\d+)/i)?.[1] || '',
        photo: existingRecord.photo_data || '',
        download_url: finalDlUrl,
      };
    }

    // 3. Persist latest status to ALL matching rows in Supabase verification_history.
    // Gracefully attempts photo_data if present, and retries without photo_data if the column
    // hasn't been added via supabase_add_photo_data_and_realtime.sql yet (zero PGRST204 loss).
    try {
      const basePayload: Record<string, any> = {
        status: currentStatus,
        reply: statusMsg,
      };

      if (finalDlUrl && (!existingRecord || existingRecord.download_url !== finalDlUrl)) {
        basePayload.download_url = finalDlUrl;
      }
      if (citizenData?.firstName && (!existingRecord || existingRecord.first_name !== citizenData.firstName)) {
        basePayload.first_name = citizenData.firstName;
      }
      if (citizenData?.middleName && (!existingRecord || existingRecord.middle_name !== citizenData.middleName)) {
        basePayload.middle_name = citizenData.middleName;
      }
      if (citizenData?.lastName && (!existingRecord || existingRecord.last_name !== citizenData.lastName)) {
        basePayload.last_name = citizenData.lastName;
      }
      if (citizenData?.dateOfBirth && (!existingRecord || existingRecord.date_of_birth !== citizenData.dateOfBirth)) {
        basePayload.date_of_birth = citizenData.dateOfBirth;
      }
      if (citizenData?.gender && (!existingRecord || existingRecord.gender !== citizenData.gender)) {
        basePayload.gender = citizenData.gender;
      }

      const payloadWithPhoto =
        citizenData?.photo && (!existingRecord || existingRecord.photo_data !== citizenData.photo)
          ? { ...basePayload, photo_data: citizenData.photo }
          : basePayload;

      if (ageResult && existingRecord?.id) {
        const { error: upErr } = await supabase
          .from('verification_history')
          .update(payloadWithPhoto)
          .or(`query_value.eq.${cleanTracking},reference.eq.${cleanTracking}`);

        if (upErr && 'photo_data' in payloadWithPhoto) {
          await supabase
            .from('verification_history')
            .update(basePayload)
            .or(`query_value.eq.${cleanTracking},reference.eq.${cleanTracking}`);
        }
      }
    } catch (dbErr) {
      console.warn('verification_history realtime update warning:', dbErr);
    }

    return NextResponse.json({
      success: currentStatus !== 'failed',
      tracking_id: cleanTracking,
      status: currentStatus,
      personalized: currentStatus === 'completed',
      message: statusMsg,
      reply: statusMsg,
      download_url: finalDlUrl || existingRecord?.download_url || null,
      pdf_url: finalDlUrl || existingRecord?.download_url || null,
      data: citizenData,
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: 'Personalization status check error: ' + err.message },
      { status: 500 }
    );
  }
}
