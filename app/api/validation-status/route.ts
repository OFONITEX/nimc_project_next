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
    const cleanRef = String(body.reference || body.tracking_id || body.nin || '').trim();
    const cleanNinArg = String(body.nin || '').replace(/\D/g, '').trim();

    if (!cleanRef) {
      return NextResponse.json(
        { success: false, error: 'Validation reference code or NIN is required.' },
        { status: 400 }
      );
    }

    const existingRecord = await findExistingValidationRecord(cleanRef, cleanNinArg);
    const effectiveRef = existingRecord?.reference || cleanRef;
    const effectiveNin = cleanNinArg || existingRecord?.query_value || cleanRef;

    const ageApiKey = (process.env.AGE_VERIFY_API_KEY || '').trim();
    if (!ageApiKey || ageApiKey.startsWith('YOUR_') || ageApiKey.length < 5) {
      return NextResponse.json({
        success: true,
        reference: effectiveRef,
        nin: effectiveNin,
        reason: 'No record found',
        status: 'processing',
        displayStatus: 'In-Progress',
        reply: 'Validation request is currently being processed by provider (Demo Mode).',
        tracking_id: null,
        photo: existingRecord?.photo_data || null,
        mock: true,
      });
    }

    const { result: ageResult, lastHttpStatus, lastText } = await queryAgeVerifyValidationStatus({
      endpoints: [
        'https://ageverify.com.ng/api/v1/nin_validation_status.php',
        'https://ageverify.com.ng/api/v1/validation_status.php',
        'https://ageverify.com.ng/developer/api/ageverify/nin_validation_status.php',
        'https://ageverify.com.ng/developer/api/ageverify/validation_status.php',
      ],
      reqBody: {
        api_key: ageApiKey,
        apiKey: ageApiKey,
        key: ageApiKey,
        reference: effectiveRef,
        nin: effectiveNin,
        tracking_id: effectiveRef,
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
      reference: parsed.reference || effectiveRef,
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
      { success: false, error: 'Validation status error: ' + err.message },
      { status: 500 }
    );
  }
}
