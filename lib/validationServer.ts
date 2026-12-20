// [GUARDRAIL: validation_status_api] — Locked by guardrails.manifest.json. Run `npm run guardrails:open -- validation_status_api` before editing.
import { getSupabaseServer } from '@/lib/supabase/server';
import { parseValidationGatewayPayload } from '@/lib/validationReport';

export function sanitizeGatewayError(msg: any): string {
  if (!msg || typeof msg !== 'string') {
    return 'Validation query could not be completed. Please try again.';
  }
  return msg
    .replace(/ageverify(\.com\.ng)?/gi, 'verification gateway')
    .replace(/age verify/gi, 'verification gateway')
    .replace(/av_live_[a-f0-9]+/gi, 'gateway_key');
}

export async function findExistingValidationRecord(cleanRef: string, cleanNin?: string) {
  const supabase = getSupabaseServer();
  const keys = Array.from(new Set([cleanRef, cleanNin].filter(Boolean) as string[]));
  if (keys.length === 0) return null;

  const orParts = keys.flatMap((k) => [`reference.eq.${k}`, `query_value.eq.${k}`]);
  const { data } = await supabase
    .from('verification_history')
    .select('*')
    .ilike('service_type', '%validation%')
    .or(orParts.join(','))
    .order('created_at', { ascending: false })
    .limit(1);

  return data && data.length > 0 ? data[0] : null;
}

export async function queryAgeVerifyValidationStatus(options: {
  endpoints: string[];
  reqBody: Record<string, any>;
  apiKey: string;
}): Promise<{ result: any; lastHttpStatus: number; lastText: string }> {
  const { endpoints, reqBody, apiKey } = options;
  let result: any = null;
  let lastHttpStatus = 502;
  let lastText = '';

  for (const endpoint of endpoints) {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 8500);

      const resp = await fetch(endpoint, {
        method: 'POST',
        cache: 'no-store',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': apiKey,
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify(reqBody),
        signal: controller.signal,
      });

      lastHttpStatus = resp.status;
      lastText = await resp.text();
      clearTimeout(timeoutId);

      try {
        const parsed = JSON.parse(lastText);
        if (parsed && (parsed.status !== undefined || parsed.success !== undefined || parsed.data !== undefined)) {
          result = parsed;
          if (parsed.status === true || parsed.data) {
            break;
          }
          if (parsed.status === false && /not\s*found/i.test(String(parsed.message || ''))) {
            break;
          }
        }
      } catch {
        // Non-JSON upstream error page; try next fallback endpoint
      }
    } catch (err: any) {
      const errCode = err?.cause?.code || err?.code || '';
      if (errCode === 'UND_ERR_CONNECT_TIMEOUT' || err?.name === 'AbortError') {
        break;
      }
    }
  }

  return { result, lastHttpStatus, lastText };
}

export async function persistValidationStatusToSupabase(options: {
  lookupKeys: string[];
  parsed: ReturnType<typeof parseValidationGatewayPayload>;
  existingRecord?: any;
}) {
  const { lookupKeys, parsed, existingRecord } = options;
  const supabase = getSupabaseServer();

  const basePayload: Record<string, any> = {
    status: parsed.status,
    reply: parsed.dbReplyText,
  };

  if (parsed.firstName) basePayload.first_name = parsed.firstName;
  if (parsed.middleName) basePayload.middle_name = parsed.middleName;
  if (parsed.lastName) basePayload.last_name = parsed.lastName;
  if (parsed.dateOfBirth) basePayload.date_of_birth = parsed.dateOfBirth;

  const payloadWithPhoto = parsed.photo
    ? { ...basePayload, photo_data: parsed.photo }
    : basePayload;

  const filterKeys = Array.from(new Set(lookupKeys.filter(Boolean)));
  if (existingRecord?.id) {
    const { error } = await supabase
      .from('verification_history')
      .update(payloadWithPhoto)
      .eq('id', existingRecord.id);

    if (error && 'photo_data' in payloadWithPhoto) {
      await supabase
        .from('verification_history')
        .update(basePayload)
        .eq('id', existingRecord.id);
    }
    return;
  }

  if (filterKeys.length > 0) {
    const orParts = filterKeys.flatMap((k) => [`reference.eq.${k}`, `query_value.eq.${k}`]);
    const { error } = await supabase
      .from('verification_history')
      .update(payloadWithPhoto)
      .ilike('service_type', '%validation%')
      .or(orParts.join(','));

    if (error && 'photo_data' in payloadWithPhoto) {
      await supabase
        .from('verification_history')
        .update(basePayload)
        .ilike('service_type', '%validation%')
        .or(orParts.join(','));
    }
  }
}
