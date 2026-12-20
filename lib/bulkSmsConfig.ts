export const SMS_PRICE_PER_PAGE = 10; // ₦10 flat per SMS page
export const MAX_SMS_RECIPIENTS = 10000; // BulkSMS Nigeria API v2 max recipients per request
export const SMS_CHUNK_SIZE = 1000; // Safe chunk size to prevent HTTP/Worker timeouts
export const SENDER_ID_MAX_LEN = 11;

export type SmsGatewayId = 'direct-corporate' | 'corporate' | 'otp' | 'direct-refund';

export interface SmsGatewayOption {
  id: SmsGatewayId;
  label: string;
  description: string;
}

export const SMS_GATEWAYS: SmsGatewayOption[] = [
  {
    id: 'direct-corporate',
    label: 'Direct Corporate (DND-Safe)',
    description: 'Recommended — bypasses DND where Sender ID is approved (auto-fallback if needed)',
  },
  {
    id: 'corporate',
    label: 'Corporate / Transactional',
    description: 'For alerts, updates, and notices using an approved Sender ID',
  },
  {
    id: 'otp',
    label: 'OTP / Verification Route',
    description: 'Dedicated high-priority route for OTPs and verification codes',
  },
  {
    id: 'direct-refund',
    label: 'Standard / Direct-Refund',
    description: 'General & promotional broadcasts (refunds undelivered numbers)',
  },
];

export function normalizeSmsGateway(raw: unknown): SmsGatewayId {
  const val = String(raw || '').toLowerCase().trim();
  if (val === 'corporate' || val === 'otp' || val === 'direct-refund' || val === 'direct-corporate') {
    return val;
  }
  return 'direct-corporate';
}

// GSM 03.38 basic + extended character sets
const GSM_BASIC_RE =
  /^[@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !"#¤%&'()*+,\-.\/0-9:;<=>?¡A-ZÄÖÑÜ§¿a-zäöñüà\^{}\\\[~\]|€]*$/;
const GSM_EXTENDED_CHARS = new Set(['^', '{', '}', '\\', '[', '~', ']', '|', '€']);

export function sanitizeSenderId(raw: string): string {
  return String(raw || '')
    .replace(/[^A-Za-z0-9\s\-]/g, '')
    .replace(/\s{2,}/g, ' ')
    .slice(0, SENDER_ID_MAX_LEN);
}

export function isValidSenderId(raw: string): boolean {
  const clean = String(raw || '').trim();
  if (clean.length < 3 || clean.length > SENDER_ID_MAX_LEN) return false;
  return /^[A-Za-z0-9][A-Za-z0-9\s\-]*[A-Za-z0-9]$/.test(clean) || /^[A-Za-z0-9]{3,11}$/.test(clean);
}

/**
 * Normalizes Nigerian phone numbers into international MSISDN without '+' (234XXXXXXXXXX).
 * Accepts: 08031234567, +2348031234567, 2348031234567, 8031234567.
 */
export function normalizeNigerianPhone(raw: string): string | null {
  const digits = String(raw || '').replace(/\D/g, '').trim();
  if (!digits) return null;

  let msisdn = '';
  if (digits.startsWith('234') && digits.length === 13) {
    msisdn = digits;
  } else if (digits.startsWith('0') && digits.length === 11) {
    msisdn = '234' + digits.slice(1);
  } else if (digits.length === 10 && /^[789]/.test(digits)) {
    msisdn = '234' + digits;
  } else {
    return null;
  }

  // Validate Nigerian mobile prefix (2347..., 2348..., 2349...)
  if (!/^234[789]\d{9}$/.test(msisdn)) {
    return null;
  }
  return msisdn;
}

export interface ParsedRecipients {
  valid: string[];
  duplicatesCount: number;
  invalid: string[];
  overLimitCount: number;
  totalRawCount: number;
}

export function parseSmsRecipients(rawInput: string | string[]): ParsedRecipients {
  const tokens = Array.isArray(rawInput)
    ? rawInput.map((t) => String(t || '').trim()).filter(Boolean)
    : String(rawInput || '')
        .split(/[\r\n,;|\t]+/)
        .map((t) => t.trim())
        .filter(Boolean);

  const seen = new Set<string>();
  const valid: string[] = [];
  const invalid: string[] = [];
  let duplicatesCount = 0;
  let overLimitCount = 0;

  for (const tok of tokens) {
    const normalized = normalizeNigerianPhone(tok);
    if (!normalized) {
      invalid.push(tok);
      continue;
    }
    if (seen.has(normalized)) {
      duplicatesCount++;
      continue;
    }
    seen.add(normalized);
    if (valid.length >= MAX_SMS_RECIPIENTS) {
      overLimitCount++;
      continue;
    }
    valid.push(normalized);
  }

  return {
    valid,
    duplicatesCount,
    invalid,
    overLimitCount,
    totalRawCount: tokens.length,
  };
}

export interface SmsPageInfo {
  encoding: 'GSM-7' | 'Unicode';
  units: number;
  singleLimit: number;
  multiLimit: number;
  pages: number;
}

export function calculateSmsPages(message: string): SmsPageInfo {
  const text = String(message || '');
  if (!text.length) {
    return { encoding: 'GSM-7', units: 0, singleLimit: 160, multiLimit: 153, pages: 0 };
  }

  const isGsm = GSM_BASIC_RE.test(text);
  if (isGsm) {
    let units = 0;
    for (const ch of text) {
      units += GSM_EXTENDED_CHARS.has(ch) ? 2 : 1;
    }
    const pages = units <= 160 ? 1 : Math.ceil(units / 153);
    return { encoding: 'GSM-7', units, singleLimit: 160, multiLimit: 153, pages };
  }

  const units = text.length;
  const pages = units <= 70 ? 1 : Math.ceil(units / 67);
  return { encoding: 'Unicode', units, singleLimit: 70, multiLimit: 67, pages };
}

export function calculateBulkSmsCost(recipientCount: number, pageCount: number): number {
  const r = Math.max(0, Math.floor(recipientCount || 0));
  const p = Math.max(0, Math.floor(pageCount || 0));
  return r * p * SMS_PRICE_PER_PAGE;
}
