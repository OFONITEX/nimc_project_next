import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseServer } from '@/lib/supabase/server';

function maskAndProxyUrl(rawUrl: string | null | undefined, origin: string, trackingId?: string): string | null {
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

    // 2. Query upstream Live Gateway with V2 priority (V2 returns download_url and full citizen report)
    // Status checking is 100% free and does not charge the API account.
    const ageApiKey = process.env.AGE_VERIFY_API_KEY || 'av_live_68735df178f2441999252efebf0fdfcf';
    
    // Priority endpoints: Try production worker gateway first (has live ageverify credentials), then direct ageverify endpoints
    const statusEndpoints = [
      'https://myninverify.com/api/personalization-status',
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
    let isGatewayConnected = false;

    for (const endpoint of statusEndpoints) {
      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 9000);

        const resp = await fetch(endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-api-key': ageApiKey,
            Authorization: `Bearer ${ageApiKey}`,
          },
          body: JSON.stringify(reqBody),
          signal: controller.signal,
        });

        clearTimeout(timeoutId);
        const text = await resp.text();
        try {
          const parsed = JSON.parse(text);
          if (parsed && (parsed.status !== undefined || parsed.success !== undefined || parsed.data)) {
            ageResult = parsed;
            isGatewayConnected = true;
            // If we received citizen data or download_url, break immediately
            const hasData = parsed.data && (parsed.data.firstName || parsed.data.firstName || parsed.data.download_url);
            if (hasData || parsed.status === true || parsed.status === 'completed' || parsed.status === 'failed') {
              break;
            }
          }
        } catch {}
      } catch (endpointErr) {
        // Continue to next endpoint in sequence
      }
    }

    let finalDlUrl: string | null = null;
    let currentStatus = existingRecord?.status || 'pending';
    let statusMsg = existingRecord?.reply || 'Personalization is being processed.';
    let citizenData: any = null;

    if (ageResult) {
      const stData = Array.isArray(ageResult.data) ? (ageResult.data[0] || {}) : (ageResult.data || {});
      const innerData = stData.data || {};

      const rawDlUrl =
        stData.download_url ||
        stData.pdf_url ||
        stData.slip_url ||
        innerData.download_url ||
        innerData.pdf_url ||
        innerData.slip_url ||
        ageResult.download_url ||
        ageResult.pdf_url ||
        ageResult.slip_url;

      if (rawDlUrl) {
        finalDlUrl = maskAndProxyUrl(rawDlUrl, request.nextUrl.origin, cleanTracking);
      }

      const combinedText = [
        stData.status,
        stData.clearance_status,
        stData.reply,
        stData.message,
        innerData.status,
        innerData.reply,
        innerData.message,
        ageResult.status,
        ageResult.message,
        ageResult.reply,
        ageResult.error,
      ]
        .filter(Boolean)
        .map((s) => String(s).toLowerCase())
        .join(' ');

      const isIpe = /\b(ipe|invalid\s*phone|clearance\s*required|requires\s*ipe)\b/i.test(combinedText);
      const isNotFound = /not\s*found|invalid\s*tracking|incorrect\s*tracking|no\s*record/i.test(combinedText);
      const isSuccess =
        !isIpe &&
        (/clear(ed)?|success(ful)?|complete(d)?|approv(ed)?|ready|done|verified|passed/i.test(combinedText) ||
        !!finalDlUrl ||
        !!(stData.firstName || innerData.firstName));
      const isFailed = !isIpe && /fail(ed)?|reject(ed)?|declin(ed)?|cancel(led)?|disapprov(ed)?/i.test(combinedText);

      if (isIpe) {
        currentStatus = 'ipe';
        statusMsg = stData.message || innerData.message || stData.reply || ageResult.message || 'Record has Invalid Phone Error (IPE). Clearance required.';
      } else if (isNotFound || isFailed) {
        currentStatus = 'failed';
        statusMsg = isNotFound
          ? 'Incorrect Tracking ID: No matching enrollment record found on NIMC server.'
          : (stData.message || innerData.message || stData.reply || ageResult.message || 'Personalization request failed.');
      } else if (isSuccess || ageResult.status === true || ageResult.status === 'success') {
        currentStatus = 'completed';
        statusMsg = stData.message || innerData.message || stData.reply || ageResult.message || 'Personalization completed successfully.';
      } else {
        currentStatus = 'processing';
        statusMsg = stData.message || innerData.message || stData.reply || ageResult.message || 'Personalization request is being processed.';
      }

      // Normalize gender to strictly 'M' or 'F'
      const rawG = String(stData.gender || innerData.gender || stData.sex || innerData.sex || existingRecord?.gender || '').trim().toUpperCase();
      let mappedGender = '';
      if (rawG === 'M' || rawG === 'MALE' || rawG.startsWith('M')) {
        mappedGender = 'M';
      } else if (rawG === 'F' || rawG === 'FEMALE' || rawG.startsWith('F')) {
        mappedGender = 'F';
      }

      // Merge citizen demographic details
      citizenData = {
        firstName: stData.firstName || innerData.firstName || existingRecord?.first_name || '',
        middleName: stData.middleName || innerData.middleName || existingRecord?.middle_name || '',
        lastName: stData.lastName || innerData.lastName || existingRecord?.last_name || '',
        dateOfBirth: stData.dateOfBirth || innerData.dateOfBirth || existingRecord?.date_of_birth || '',
        gender: mappedGender,
        idNumber: stData.idNumber || stData.nin || innerData.idNumber || innerData.nin || '',
        photo: stData.photo || innerData.photo || existingRecord?.photo_data || '',
        download_url: finalDlUrl,
      };

      // Append NIN into reply if present and not already appended
      if (citizenData.idNumber && !statusMsg.includes(citizenData.idNumber)) {
        statusMsg = `${statusMsg} NIN: ${citizenData.idNumber}`.trim();
      }
    } else {
      // Fallback to existing database record if gateway is temporarily unreachable
      if (existingRecord) {
        const rep = String(existingRecord.reply || '').toLowerCase();
        const stat = String(existingRecord.status || '').toLowerCase();
        if (stat === 'completed' || stat === 'successful' || rep.includes('success') || rep.includes('clear')) {
          currentStatus = 'completed';
        }
        finalDlUrl = existingRecord.download_url || maskAndProxyUrl(`https://ageverify.com.ng/api/v2/download_personalization_slip.php?tracking_id=${cleanTracking}`, request.nextUrl.origin, cleanTracking);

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
    }

    // 3. Update verification_history with complete provider report
    // STRICT RULE: Never query or update non-existent columns: 'nin', 'photo_data', 'updated_at' (prevents PGRST204 errors).
    if (existingRecord?.id) {
      try {
        const updatePayload: Record<string, any> = {
          status: currentStatus,
          reply: statusMsg,
        };

        if (finalDlUrl && (!existingRecord.download_url || existingRecord.download_url !== finalDlUrl)) {
          updatePayload.download_url = finalDlUrl;
        }
        if (citizenData?.firstName && (!existingRecord.first_name || existingRecord.first_name !== citizenData.firstName)) {
          updatePayload.first_name = citizenData.firstName;
        }
        if (citizenData?.middleName && (!existingRecord.middle_name || existingRecord.middle_name !== citizenData.middleName)) {
          updatePayload.middle_name = citizenData.middleName;
        }
        if (citizenData?.lastName && (!existingRecord.last_name || existingRecord.last_name !== citizenData.lastName)) {
          updatePayload.last_name = citizenData.lastName;
        }
        if (citizenData?.dateOfBirth && (!existingRecord.date_of_birth || existingRecord.date_of_birth !== citizenData.dateOfBirth)) {
          updatePayload.date_of_birth = citizenData.dateOfBirth;
        }
        if (citizenData?.gender && (!existingRecord.gender || existingRecord.gender !== citizenData.gender)) {
          updatePayload.gender = citizenData.gender;
        }

        await supabase
          .from('verification_history')
          .update(updatePayload)
          .eq('id', existingRecord.id);
      } catch (dbErr) {
        console.warn('verification_history realtime update warning:', dbErr);
      }
    }

    return NextResponse.json({
      success: currentStatus !== 'failed',
      tracking_id: cleanTracking,
      status: currentStatus,
      personalized: currentStatus === 'completed',
      message: statusMsg,
      reply: statusMsg,
      download_url: finalDlUrl || existingRecord?.download_url,
      pdf_url: finalDlUrl || existingRecord?.download_url,
      data: citizenData,
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: 'Personalization status check error: ' + err.message },
      { status: 500 }
    );
  }
}
