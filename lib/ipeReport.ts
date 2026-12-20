// [GUARDRAIL: ipe_status_api] — Locked by guardrails.manifest.json. Run `npm run guardrails:open -- ipe_status_api` before editing.
export type CanonicalIpeStatus = 'new' | 'pending' | 'processing' | 'cleared' | 'refunded' | 'failed';

const NOISE_IPE_REPLY_RE =
  /^(tracking\s*id\s*not\s*found|batch\s*not\s*found|ipe\s*request\s*status|request\s*status|status\s*check|record\s*found|ipe\s*clearance\s*(request\s*)?(received|queued|submitted).*|request\s*is\s*queued.*|checking\s*gateway.*)$/i;

export function isNoiseIpeReply(msg?: string | null): boolean {
  if (!msg || typeof msg !== 'string') return true;
  const s = msg.trim();
  if (!s) return true;
  if (NOISE_IPE_REPLY_RE.test(s)) return true;
  const lower = s.toLowerCase();
  return lower === 'pending' || lower === 'processing' || lower === 'new' || lower === 'ok' || lower === 'success';
}

export function normalizeTidForMatch(raw?: string | null): string {
  return String(raw || '')
    .replace(/[^A-Za-z0-9]/g, '')
    .trim()
    .toUpperCase();
}

export function tidsMatch(a?: string | null, b?: string | null): boolean {
  const na = normalizeTidForMatch(a);
  const nb = normalizeTidForMatch(b);
  if (!na || !nb) return false;
  if (na === nb) return true;
  return na.replace(/O/g, '0') === nb.replace(/O/g, '0');
}

export function mapIpeProviderStatus(rawStatus?: string | null, isRefunded?: boolean): CanonicalIpeStatus {
  const s = String(rawStatus || '').trim().toLowerCase();
  if (isRefunded) return 'refunded';
  if (s === 'new' || s === 'submitted' || s === 'fresh') return 'new';
  if (s === 'pending' || s === 'queued' || s === 'waiting') return 'pending';
  if (
    s === 'processing' ||
    s === 'in progress' ||
    s === 'in-progress' ||
    s === 'in_progress' ||
    s === 'working' ||
    s === 'review' ||
    s === 'treating'
  ) {
    return 'processing';
  }
  if (
    s === 'completed' ||
    s === 'cleared' ||
    s === 'successful' ||
    s === 'success' ||
    s === 'approved' ||
    s === 'verified' ||
    s === 'passed' ||
    s === 'done'
  ) {
    return 'cleared';
  }
  if (s === 'fail' || s === 'failed' || s === 'rejected' || s === 'declined' || s === 'cancelled' || s === 'canceled' || s === 'error') {
    return 'failed';
  }
  return 'pending';
}

export function defaultReplyForIpeStatus(status: CanonicalIpeStatus): string {
  if (status === 'new') return 'New — Received by provider and awaiting queue pickup.';
  if (status === 'pending') return 'Pending — Queued at provider for clearance.';
  if (status === 'processing') return 'Processing — Currently being worked on by provider.';
  if (status === 'cleared') return 'IPE Clearance completed successfully.';
  if (status === 'refunded') return 'IPE clearance failed and was refunded.';
  if (status === 'failed') return 'IPE clearance could not be processed by provider.';
  return 'Pending — Queued at provider for clearance.';
}

export function extractIpeMatchFromPayload(payload: any, targetId: string, batchId?: string): any | null {
  if (!payload || typeof payload !== 'object') return null;

  const pickFromArray = (arr: any[]) => {
    const exact = arr.find(
      (r) =>
        r &&
        typeof r === 'object' &&
        (tidsMatch(r.tracking_id, targetId) ||
          tidsMatch(r.tracking_no, targetId) ||
          tidsMatch(r.trackingNo, targetId) ||
          (batchId && tidsMatch(r.batch_id, batchId)))
    );
    if (exact) return exact;
    if (arr.length === 1 && arr[0] && typeof arr[0] === 'object' && arr[0].status) {
      return arr[0];
    }
    return null;
  };

  if (payload.data && Array.isArray(payload.data.records) && payload.data.records.length > 0) {
    const m = pickFromArray(payload.data.records);
    if (m) return m;
  }
  if (Array.isArray(payload.records) && payload.records.length > 0) {
    const m = pickFromArray(payload.records);
    if (m) return m;
  }
  if (payload.data && Array.isArray(payload.data.requests) && payload.data.requests.length > 0) {
    const m = pickFromArray(payload.data.requests);
    if (m) return m;
  }
  if (Array.isArray(payload.requests) && payload.requests.length > 0) {
    const m = pickFromArray(payload.requests);
    if (m) return m;
  }
  if (Array.isArray(payload.data) && payload.data.length > 0) {
    const m = pickFromArray(payload.data);
    if (m) return m;
  }
  if (payload.data && typeof payload.data === 'object' && !Array.isArray(payload.data)) {
    const d = payload.data;
    if (d.status || d.admin_reply || d.reply || tidsMatch(d.tracking_id, targetId)) {
      return d;
    }
  }
  if (payload.admin_reply || payload.nin || tidsMatch(payload.tracking_id, targetId)) {
    return payload;
  }
  return null;
}

export async function queryIpeProviderStatus(options: {
  trackingId: string;
  batchId?: string;
  isSpecial?: boolean;
  apiKey: string;
}): Promise<{ matched: any | null; envelope: any | null; batchId: string | null }> {
  const { trackingId, batchId, isSpecial, apiKey } = options;
  const cleanId = normalizeTidForMatch(trackingId);
  const cleanBatch = String(batchId || '').trim();
  const validBatch =
    cleanBatch && !cleanBatch.startsWith('IPE-') && !cleanBatch.startsWith('IPE_') ? cleanBatch : '';

  const headers = {
    'Content-Type': 'application/json',
    'x-api-key': apiKey,
    Authorization: `Bearer ${apiKey}`,
  };

  const fetchSpecial = async () => {
    const urls = [
      ...(validBatch
        ? [
            `https://ageverify.com.ng/api/v1/ipe_special_status.php?api_key=${encodeURIComponent(apiKey)}&batch_id=${encodeURIComponent(validBatch)}&tracking_ids=${encodeURIComponent(cleanId)}`,
          ]
        : []),
      `https://ageverify.com.ng/api/v1/ipe_special_status.php?api_key=${encodeURIComponent(apiKey)}&tracking_ids=${encodeURIComponent(cleanId)}`,
      `https://ageverify.com.ng/api/v1/ipe_special_status.php?api_key=${encodeURIComponent(apiKey)}`,
    ];

    for (const u of urls) {
      try {
        const controller = new AbortController();
        const t = setTimeout(() => controller.abort(), 8000);
        const r = await fetch(u, { cache: 'no-store', headers, signal: controller.signal });
        clearTimeout(t);
        const txt = await r.text();
        let j: any = null;
        try {
          j = JSON.parse(txt);
        } catch {}
        if (j) {
          const match = extractIpeMatchFromPayload(j, cleanId, validBatch);
          if (match && (match.status || match.admin_reply || match.reply)) {
            return { matched: match, envelope: j, batchId: match.batch_id || validBatch || null };
          }
        }
      } catch {}
    }
    return null;
  };

  const fetchClearance = async () => {
    const payloads: Record<string, any>[] = [
      ...(validBatch ? [{ api_key: apiKey, batch_id: validBatch, tracking_id: cleanId }] : []),
      { api_key: apiKey, tracking_id: cleanId },
      { api_key: apiKey, tracking_ids: [cleanId] },
      // If user entered O instead of 0, retry with O->0 normalized ID
      ...(cleanId.includes('O') ? [{ api_key: apiKey, tracking_id: cleanId.replace(/O/g, '0') }] : []),
    ];

    for (const bodyObj of payloads) {
      try {
        const controller = new AbortController();
        const t = setTimeout(() => controller.abort(), 8000);
        const r = await fetch('https://ageverify.com.ng/api/v1/ipe_clearance_status.php', {
          method: 'POST',
          cache: 'no-store',
          headers,
          body: JSON.stringify(bodyObj),
          signal: controller.signal,
        });
        clearTimeout(t);
        const txt = await r.text();
        let j: any = null;
        try {
          j = JSON.parse(txt);
        } catch {}
        if (j) {
          const match = extractIpeMatchFromPayload(j, cleanId, validBatch);
          if (match && (match.status || match.reply || match.admin_reply)) {
            return {
              matched: match,
              envelope: j,
              batchId: j?.data?.batch_id || match.batch_id || validBatch || null,
            };
          }
        }
      } catch {}
    }
    return null;
  };

  // Query the matching IPE channel first, only falling back to the alternate channel if not found
  if (isSpecial) {
    const sp = await fetchSpecial();
    if (sp) return sp;
    const cl = await fetchClearance();
    if (cl) return cl;
  } else {
    const cl = await fetchClearance();
    if (cl) return cl;
    const sp = await fetchSpecial();
    if (sp) return sp;
  }

  return { matched: null, envelope: null, batchId: validBatch || null };
}

export function parseSpecialIpeSubmitResponse(
  ageResult: any,
  cleanId: string
): {
  accepted: boolean;
  skippedReason?: string;
  error?: string;
  batchId?: string;
  reference?: string;
  ipeLabel?: string;
  providerStatus?: string;
} {
  if (!ageResult || typeof ageResult !== 'object') {
    return { accepted: false, error: 'Empty or invalid response from Special IPE gateway.' };
  }

  const rawMsg = String(ageResult.message || ageResult.reply || ageResult.error || '').trim();
  const data = ageResult.data && typeof ageResult.data === 'object' && !Array.isArray(ageResult.data)
    ? ageResult.data
    : {};

  if (ageResult.status !== true) {
    if (/insufficient\s*wallet\s*balance/i.test(rawMsg)) {
      return {
        accepted: false,
        error: 'Special IPE gateway is temporarily unavailable. Please contact support.',
      };
    }
    if (/not\s*found|invalid\s*tracking|incorrect\s*tracking|no\s*record/i.test(rawMsg)) {
      return {
        accepted: false,
        error: 'Incorrect Tracking ID: No matching enrollment record found on NIMC server. Please verify the characters on the slip.',
      };
    }
    return {
      accepted: false,
      error: rawMsg || 'Special IPE request rejected by provider gateway.',
    };
  }

  const batchId = String(data.batch_id || ageResult.batch_id || '').trim() || undefined;
  const reference = String(data.reference || ageResult.reference || batchId || '').trim() || undefined;
  const ipeLabel = String(data.ipe_label || data.ipe_type || '').trim() || undefined;
  const providerStatus = typeof data.status === 'string' ? data.status : undefined;

  const skippedArr = Array.isArray(data.skipped) ? data.skipped : [];
  const acceptedArr = Array.isArray(data.accepted) ? data.accepted : null;
  const hasAcceptedCount = typeof data.accepted_count === 'number';

  const skippedItem = skippedArr.find((s: any) =>
    tidsMatch(typeof s === 'string' ? s : s?.tracking_id || s?.tracking_no, cleanId)
  );
  const inAccepted = acceptedArr
    ? acceptedArr.some((id: any) => tidsMatch(typeof id === 'string' ? id : id?.tracking_id, cleanId))
    : true;

  if ((hasAcceptedCount && data.accepted_count <= 0) || !inAccepted || skippedItem) {
    const reason =
      (skippedItem && typeof skippedItem === 'object' ? skippedItem.reason : null) ||
      (skippedArr[0] && typeof skippedArr[0] === 'object' ? skippedArr[0].reason : null) ||
      'Tracking ID was skipped by provider (may already be pending for this type).';
    return {
      accepted: false,
      skippedReason: reason,
      error: reason,
      batchId,
      reference,
    };
  }

  return {
    accepted: true,
    batchId,
    reference,
    ipeLabel,
    providerStatus,
  };
}

export function formatIpeReplyText(matched: any, status: CanonicalIpeStatus, fallbackTrackingId: string): string {
  const rawAdminReply = String(
    matched?.admin_reply || matched?.adminReply || matched?.reply || matched?.comment || matched?.remark || ''
  ).trim();

  if (status === 'cleared') {
    if (rawAdminReply.includes('=')) {
      const [left, right] = rawAdminReply.split('=').map((s: string) => s.trim());
      const parts = [left || fallbackTrackingId];
      if (right) {
        if (/^\d{11}$/.test(right)) {
          parts.push(`NIN: ${right}`);
        } else {
          parts.push(`Result: ${right}`);
        }
      }
      return parts.join(' | ');
    }
    if (rawAdminReply && !isNoiseIpeReply(rawAdminReply)) {
      return rawAdminReply;
    }
    return defaultReplyForIpeStatus('cleared');
  }

  if (status === 'failed' || status === 'refunded') {
    return rawAdminReply && !isNoiseIpeReply(rawAdminReply)
      ? `IPE clearance failed: ${rawAdminReply}`
      : defaultReplyForIpeStatus(status);
  }

  // Non-terminal states: new, pending, processing
  if (rawAdminReply && !isNoiseIpeReply(rawAdminReply)) {
    return rawAdminReply;
  }
  return defaultReplyForIpeStatus(status);
}
