// [GUARDRAIL: validation_status_api] — Locked by guardrails.manifest.json. Run `npm run guardrails:open -- validation_status_api` before editing.
export interface ParsedValidationReport {
  id: string;
  nin: string;
  reference: string;
  serviceType: string;
  reason: string;
  timestamp: string;
  rawCreatedAt: string;
  status: 'completed' | 'processing' | 'pending' | 'new' | 'failed';
  displayStatus: 'Successful' | 'In-Progress' | 'new' | 'Pending' | 'Failed';
  reply: string;
  trackingId: string | null;
  photo: string | null;
  firstName: string;
  middleName: string;
  lastName: string;
  dateOfBirth: string;
  isV2: boolean;
  needsLiveSync: boolean;
}

export function normalizeValidationPhoto(raw: any): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed === 'null' || trimmed === 'undefined') return null;
  if (
    trimmed.startsWith('data:image/') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('/img/') ||
    trimmed.startsWith('/slip/') ||
    trimmed.startsWith('/api/')
  ) {
    return trimmed;
  }
  const cleanB64 = trimmed.replace(/[\r\n\s"']/g, '');
  if (!cleanB64) return null;
  if (cleanB64.startsWith('iVBOR')) return `data:image/png;base64,${cleanB64}`;
  return `data:image/jpeg;base64,${cleanB64}`;
}

export function formatValidationTypeLabel(rawType?: string | null, serviceType?: string | null): string {
  const src = String(rawType || serviceType || '').trim();
  const lower = src.toLowerCase();
  if (!lower) return 'No record found';
  if (lower.includes('no_record') || lower.includes('no record')) return 'No record found';
  if (lower.includes('bank')) return 'Bank validation';
  if (lower.includes('sim')) return 'SIM Registration';
  if (lower.includes('photo')) return 'Photograph error';
  if (lower.includes('mod')) return 'Modification validation';
  if (lower === 'validation_v2' || lower === 'nin_validation_v2') return 'NIN Validation V2';
  return src.replace(/^validation_/i, '').replace(/_/g, ' ').trim() || 'No record found';
}

export function formatValidationTimestamp(isoOrDate?: string | null): string {
  if (!isoOrDate) return '';
  const dt = new Date(isoOrDate);
  if (isNaN(dt.getTime())) return String(isoOrDate);
  try {
    return dt.toLocaleString('sv-SE', { timeZone: 'Africa/Lagos' });
  } catch {
    return dt.toISOString().replace('T', ' ').slice(0, 19);
  }
}

function tryParseJson(raw: any): Record<string, any> | null {
  if (!raw) return null;
  if (typeof raw === 'object' && !Array.isArray(raw)) return raw;
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed.startsWith('{') && !trimmed.startsWith('[')) return null;
  try {
    const parsed = JSON.parse(trimmed);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function extractNameAndDobFromReply(replyText: string): {
  firstName: string;
  middleName: string;
  lastName: string;
  dateOfBirth: string;
} {
  const empty = { firstName: '', middleName: '', lastName: '', dateOfBirth: '' };
  if (!replyText) return empty;
  const colonIdx = replyText.indexOf(':');
  if (colonIdx === -1) return empty;
  const left = replyText.slice(0, colonIdx).trim();
  const right = replyText.slice(colonIdx + 1).trim();
  // Ensure it actually looks like "CITIZEN NAME : DD-MM-YYYY" (not "Incorrect Reference : ...")
  if (!/\d{2}[-/]\d{2}[-/]\d{2,4}/.test(right)) return empty;
  const parts = left.split(/\s+/).filter(Boolean);
  return {
    firstName: parts[0] || '',
    middleName: parts.length > 2 ? parts.slice(1, -1).join(' ') : '',
    lastName: parts.length > 1 ? parts[parts.length - 1] : '',
    dateOfBirth: right,
  };
}

const TRANSIENT_NOISE_RE =
  /^(too\s*many\s*attempts\.?|tracking\s*id\s*must\s*be\s*exactly\s*15\s*characters|validation\s*request\s*(received|queued|submitted).*|awaiting\s*provider\s*report\.{0,3}|pending\s*processing|reason:\s*.*|tracking\s*id:\s*.*)$/i;

function cleanNoiseReply(raw: string): string {
  const s = String(raw || '').trim();
  if (!s || TRANSIENT_NOISE_RE.test(s)) return '';
  return s;
}

export function mapValidationStatus(
  rawStatus?: string | null,
  fallbackStatus?: string | null
): {
  status: 'completed' | 'processing' | 'pending' | 'new' | 'failed';
  displayStatus: 'Successful' | 'In-Progress' | 'new' | 'Pending' | 'Failed';
} {
  const s = String(rawStatus || fallbackStatus || 'new').trim().toLowerCase();
  if (/(success|complete|clear|approv|verified|done)/.test(s)) {
    return { status: 'completed', displayStatus: 'Successful' };
  }
  if (/(in[-\s_]?progress|process|review|treating)/.test(s)) {
    return { status: 'processing', displayStatus: 'In-Progress' };
  }
  if (/(fail|reject|declin|cancel|error|not\s*found)/.test(s)) {
    return { status: 'failed', displayStatus: 'Failed' };
  }
  if (s === 'new' || s === 'pending' || s === 'queued' || s === 'submitted') {
    return { status: 'new', displayStatus: 'new' };
  }
  return { status: 'new', displayStatus: 'new' };
}

export function parseValidationHistoryRow(row: any): ParsedValidationReport {
  const inner = tryParseJson(row?.reply);
  const fullReplyStr = String(row?.reply || '').trim();

  // Extract optional metadata tags when stored in readable pipe-delimited format:
  // "<REPLY> | Tracking ID: <TRACKING_ID> | Reason: <REASON>"
  const trackingMatch = fullReplyStr.match(/\|\s*Tracking ID:\s*([^|]+)/i);
  const reasonMatch = fullReplyStr.match(/\|\s*Reason:\s*([^|]+)/i);
  const rawPipeMain = fullReplyStr.split('|')[0].trim();

  // Strictly prefer actual provider reply field (never inner.message noise like "Too Many Attempts.")
  const rawReplyStr = inner ? cleanNoiseReply(String(inner.reply || '')) : cleanNoiseReply(rawPipeMain);

  const serviceType = String(row?.service_type || 'validation_no_record_found');
  const isV2 = serviceType.toLowerCase().includes('v2');

  const reason = formatValidationTypeLabel(
    inner?.validationErrorType || inner?.validation_type || inner?.reason || reasonMatch?.[1]?.trim(),
    serviceType
  );

  const parsedNameDob = extractNameAndDobFromReply(rawReplyStr);
  const dbFullName = [row?.first_name, row?.middle_name, row?.last_name].filter(Boolean).join(' ').trim();
  const formattedFromCols =
    dbFullName && row?.date_of_birth
      ? `${dbFullName} : ${row.date_of_birth}`
      : dbFullName || '';

  const replyText = rawReplyStr || formattedFromCols || '';
  const trackingId = (inner?.tracking_id ? String(inner.tracking_id).trim() : null) || trackingMatch?.[1]?.trim() || null;
  const photo = normalizeValidationPhoto(row?.photo_data || inner?.photo);

  const isLegacyFalseNotFound =
    String(row?.status || '').toLowerCase() === 'failed' &&
    /incorrect reference \/ nin:\s*no matching validation record/i.test(rawPipeMain) &&
    !trackingId;

  const hasProviderProgress = Boolean(photo || trackingId || parsedNameDob.firstName);
  const effectiveRawStatus = inner?.status || row?.status;
  const mapped = isLegacyFalseNotFound
    ? { status: 'new' as const, displayStatus: 'new' as const }
    : mapValidationStatus(effectiveRawStatus, row?.status);

  // If status is 'new'/'pending' yet provider already returned photo/trackingId/reply, promote to In-Progress
  const { status, displayStatus } =
    mapped.status === 'new' && hasProviderProgress
      ? { status: 'processing' as const, displayStatus: 'In-Progress' as const }
      : mapped;

  // Sync automatically if non-terminal or missing details
  const needsLiveSync =
    isLegacyFalseNotFound ||
    status === 'new' ||
    status === 'pending' ||
    status === 'processing' ||
    (status === 'completed' && (!photo || !trackingId || !parsedNameDob.firstName));

  return {
    id: String(row?.id || row?.reference || row?.query_value || Math.random()),
    nin: String(inner?.nin || row?.query_value || row?.reference || '').trim(),
    reference: String(row?.reference || row?.query_value || '').trim(),
    serviceType,
    reason,
    timestamp: formatValidationTimestamp(inner?.created_at || row?.created_at),
    rawCreatedAt: String(row?.created_at || ''),
    status,
    displayStatus,
    reply: replyText,
    trackingId,
    photo,
    firstName: row?.first_name || parsedNameDob.firstName || '',
    middleName: row?.middle_name || parsedNameDob.middleName || '',
    lastName: row?.last_name || parsedNameDob.lastName || '',
    dateOfBirth: row?.date_of_birth || parsedNameDob.dateOfBirth || '',
    isV2,
    needsLiveSync,
  };
}

export function parseValidationGatewayPayload(ageResult: any, existingRecord?: any) {
  const existingParsed = existingRecord ? parseValidationHistoryRow(existingRecord) : null;
  const stData = Array.isArray(ageResult?.data) ? (ageResult.data[0] || {}) : (ageResult?.data || {});
  const req0 = Array.isArray(stData?.requests) ? (stData.requests[0] || {}) : {};
  const innerFromSt = tryParseJson(stData?.reply);
  const innerFromReq = tryParseJson(req0?.reply);
  const inner = innerFromReq || innerFromSt || {};

  const envelopeMessage = String(ageResult?.message || ageResult?.error || ageResult?.reply || '').trim();
  const jobMessage = String(
    inner?.message ||
      inner?.reply ||
      req0?.message ||
      (typeof req0?.reply === 'string' && !req0.reply.trim().startsWith('{') ? req0.reply : '') ||
      stData?.message ||
      (typeof stData?.reply === 'string' && !stData.reply.trim().startsWith('{') ? stData.reply : '') ||
      ''
  ).trim();

  const rawJobStatus = String(
    inner?.status || req0?.status || stData?.status || stData?.batch_status || ''
  ).trim();

  const reason = formatValidationTypeLabel(
    inner?.validationErrorType || req0?.validation_type || stData?.validation_type || existingParsed?.reason,
    existingRecord?.service_type
  );

  const nin = String(
    inner?.nin || req0?.nin || stData?.nin || existingParsed?.nin || existingRecord?.query_value || ''
  ).trim();

  const trackingId =
    String(
      inner?.tracking_id || req0?.tracking_id || stData?.tracking_id || existingParsed?.trackingId || ''
    ).trim() || null;

  const photo = normalizeValidationPhoto(
    inner?.photo || req0?.photo || stData?.photo || existingParsed?.photo || existingRecord?.photo_data
  );

  const rawReplyDisplay = cleanNoiseReply(
    String(
      inner?.reply ||
        (typeof req0?.reply === 'string' && !req0.reply.trim().startsWith('{') ? req0.reply : '') ||
        (typeof stData?.reply === 'string' && !stData.reply.trim().startsWith('{') ? stData.reply : '') ||
        ''
    )
  );

  const combinedJobText = [rawJobStatus, jobMessage].filter(Boolean).join(' ').toLowerCase();
  const isTimeout = /time(d)?\s*out|timeout|10001\s*milliseconds|connection\s*error|could\s*not\s*connect|curl\s*error/i.test(
    combinedJobText + ' ' + envelopeMessage.toLowerCase()
  );

  const hasJobData = Boolean(
    stData &&
      typeof stData === 'object' &&
      !Array.isArray(ageResult?.data) &&
      Object.keys(stData).length > 0
  ) || (Array.isArray(ageResult?.data) && ageResult.data.length > 0);

  const isEnvelopeNotFound =
    ageResult?.status === false &&
    !hasJobData &&
    /not\s*found|no\s*matching|invalid\s*reference/i.test(envelopeMessage);

  let status: 'completed' | 'processing' | 'pending' | 'new' | 'failed' = 'new';
  let displayStatus: 'Successful' | 'In-Progress' | 'new' | 'Pending' | 'Failed' = 'new';

  const rawLower = rawJobStatus.toLowerCase();
  if (isTimeout) {
    status = 'processing';
    displayStatus = 'In-Progress';
  } else if (isEnvelopeNotFound) {
    status = 'failed';
    displayStatus = 'Failed';
  } else if (/(success|complete|clear|approv|verified|done)/i.test(rawLower)) {
    status = 'completed';
    displayStatus = 'Successful';
  } else if (/(fail|reject|declin|cancel|error)/i.test(rawLower)) {
    status = 'failed';
    displayStatus = 'Failed';
  } else if (/(in[-\s_]?progress|process|review|treating)/i.test(rawLower)) {
    status = 'processing';
    displayStatus = 'In-Progress';
  } else if (['new', 'pending', 'queued', 'submitted'].includes(rawLower)) {
    if (rawReplyDisplay || trackingId || photo) {
      status = 'processing';
      displayStatus = 'In-Progress';
    } else {
      status = 'new';
      displayStatus = 'new';
    }
  } else if (existingParsed) {
    status = existingParsed.status;
    displayStatus = existingParsed.displayStatus;
  }

  const finalReplyDisplay = isEnvelopeNotFound
    ? (envelopeMessage || 'Validation reference not found on provider gateway.')
    : (rawReplyDisplay || cleanNoiseReply(existingParsed?.reply || ''));

  const { firstName, middleName, lastName, dateOfBirth } = extractNameAndDobFromReply(finalReplyDisplay);

  const dbReplyParts = [];
  if (finalReplyDisplay) dbReplyParts.push(finalReplyDisplay);
  if (trackingId) dbReplyParts.push(`Tracking ID: ${trackingId}`);
  if (reason) dbReplyParts.push(`Reason: ${reason}`);

  return {
    success: status !== 'failed',
    reference: String(stData?.reference || req0?.batch_id || stData?.batch_id || existingRecord?.reference || '').trim(),
    nin,
    reason,
    status,
    displayStatus,
    reply: finalReplyDisplay,
    trackingId,
    photo,
    firstName,
    middleName,
    lastName,
    dateOfBirth,
    dbReplyText: dbReplyParts.join(' | '),
    raw: stData,
  };
}
