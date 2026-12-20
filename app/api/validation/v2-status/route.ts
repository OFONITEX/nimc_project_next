// [GUARDRAIL: validation_status_api] — Locked by guardrails.manifest.json. Run `npm run guardrails:open -- validation_status_api` before editing.
import { NextRequest, NextResponse } from 'next/server';
import { parseValidationGatewayPayload } from '@/lib/validationReport';
import {
  findExistingValidationRecord,
  persistValidationStatusToSupabase,
  queryAgeVerifyValidationStatus,
  sanitizeGatewayError,
} from '@/lib/validationServer';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const cleanRef = String(body.reference || body.batch_id || '').trim();
    const cleanNin = String(body.nin || '').replace(/\D/g, '').trim();

    if (!cleanRef && !cleanNin) {
      return NextResponse.json(
        { success: false, error: 'Batch reference code or NIN is required.' },
        { status: 400 }
      );
    }

    const existingRecord = await findExistingValidationRecord(cleanRef, cleanNin);
    const effectiveRef = existingRecord?.reference || cleanRef;
    const effectiveNin = cleanNin || existingRecord?.query_value || '';

    const ageApiKey = (process.env.AGE_VERIFY_API_KEY || '').trim();
    if (!ageApiKey || ageApiKey.startsWith('YOUR_') || ageApiKey.length < 5) {
      return NextResponse.json({
        success: true,
        reference: effectiveRef,
        batch_id: effectiveRef,
        nin: effectiveNin,
        reason: 'Modification validation',
        status: 'processing',
        displayStatus: 'In-Progress',
        reply: 'Validation V2 request is being processed (Demo Mode).',
        tracking_id: null,
        photo: existingRecord?.photo_data || null,
        mock: true,
      });
    }

    const { result: ageResult, lastHttpStatus, lastText } = await queryAgeVerifyValidationStatus({
      endpoints: ['https://ageverify.com.ng/api/v1/nin_validation_v2_status.php'],
      reqBody: {
        api_key: ageApiKey,
        batch_id: effectiveRef,
        reference: effectiveRef,
        nin: effectiveNin,
      },
      apiKey: ageApiKey,
    });

    if (!ageResult) {
      const fallbackMsg = lastText.trim().startsWith('<')
        ? `Provider gateway endpoint error (HTTP ${lastHttpStatus}). Please retry in a few moments.`
        : sanitizeGatewayError(lastText);
      return NextResponse.json({ success: false, error: fallbackMsg }, { status: 200 });
    }

    const parsed = parseValidationGatewayPayload(ageResult, existingRecord);
    await persistValidationStatusToSupabase({
      lookupKeys: [effectiveRef, cleanRef, effectiveNin],
      parsed,
      existingRecord,
    });

    return NextResponse.json({
      success: parsed.success,
      reference: parsed.reference || effectiveRef || effectiveNin,
      batch_id: effectiveRef || parsed.reference,
      nin: parsed.nin || effectiveNin,
      reason: parsed.reason,
      status: parsed.status,
      displayStatus: parsed.displayStatus,
      reply: parsed.reply,
      tracking_id: parsed.trackingId,
      photo: parsed.photo,
      data: {
        ...parsed.raw,
        nin: parsed.nin || effectiveNin,
        reason: parsed.reason,
        reply: parsed.reply,
        tracking_id: parsed.trackingId,
        photo: parsed.photo,
        firstName: parsed.firstName,
        middleName: parsed.middleName,
        lastName: parsed.lastName,
        dateOfBirth: parsed.dateOfBirth,
      },
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: 'Validation V2 status error: ' + err.message },
      { status: 500 }
    );
  }
}
