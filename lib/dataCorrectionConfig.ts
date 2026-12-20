export type CorrectionSessionType =
  | 'dob_under_5'
  | 'dob_above_5'
  | 'name'
  | 'phone'
  | 'address'
  | 'lga_origin';

export interface CorrectionSessionDefinition {
  id: CorrectionSessionType;
  label: string;
  shortLabel: string;
  formTitle: string;
  formSubtitle: string;
  sectionTitle: string;
  sectionSubtitle: string;
  serviceType: string;
  processingBadge: string;
  processingTimeNote: string;
  /** Pricing pending from administrator — set per role when ready */
  pricing: {
    admin: number | null;
    agent: number | null;
    operator: number | null;
  };
}

export const CORRECTION_SESSIONS: CorrectionSessionDefinition[] = [
  {
    id: 'dob_under_5',
    label: 'Date of Birth Correction',
    shortLabel: 'Date of Birth',
    formTitle: 'DOB Modification Form',
    formSubtitle: 'Complete all fields for date of birth processing',
    sectionTitle: 'DATE OF BIRTH CORRECTION',
    sectionSubtitle: 'Provide the previous date of birth and your requested correct date of birth',
    serviceType: 'data_correction_dob_under_5',
    processingBadge: '3–5 days',
    processingTimeNote: 'Note: Date of birth modification takes 3 to 5 days depending on NIMC network at the point of submission.',
    pricing: { admin: 60000, agent: 60000, operator: 60000 },
  },
  {
    id: 'dob_above_5',
    label: 'DOB above 5 years',
    shortLabel: 'DOB Above 5 Years',
    formTitle: 'DOB Above 5 Years Form',
    formSubtitle: 'Complete all fields for date of birth modification above 5 years',
    sectionTitle: 'DATE OF BIRTH CORRECTION (ABOVE 5 YEARS)',
    sectionSubtitle: 'Provide your current date of birth on file and target date of birth (difference > 5 years)',
    serviceType: 'data_correction_dob_above_5',
    processingBadge: '3–5 days',
    processingTimeNote: 'Note: Date of birth modification takes 3 to 5 days depending on NIMC network at the point of submission.',
    pricing: { admin: 80000, agent: 80000, operator: 80000 },
  },
  {
    id: 'name',
    label: 'Name Correction',
    shortLabel: 'Name Correction',
    formTitle: 'Name Correction Form',
    formSubtitle: 'Complete all fields for NIN name modification processing',
    sectionTitle: 'NAME CORRECTION',
    sectionSubtitle: 'Provide the new name, a new email, and the email password for your NIN',
    serviceType: 'data_correction_name',
    processingBadge: '3 days',
    processingTimeNote: 'Note: Name modification takes 3 days depending on NIMC network at the point of submission.',
    pricing: { admin: 7500, agent: 7500, operator: 7500 },
  },
  {
    id: 'phone',
    label: 'Phone Number',
    shortLabel: 'Phone Number',
    formTitle: 'Phone Number Correction Form',
    formSubtitle: 'Complete all fields to update your NIN phone number',
    sectionTitle: 'PHONE NUMBER CORRECTION',
    sectionSubtitle: 'Provide the new phone number, a new email, and the email password',
    serviceType: 'data_correction_phone',
    processingBadge: '3 days',
    processingTimeNote: 'Note: Phone number modification takes 3 days depending on NIMC network at the point of submission.',
    pricing: { admin: 7500, agent: 7500, operator: 7500 },
  },
  {
    id: 'address',
    label: 'Address Correction',
    shortLabel: 'Address Correction',
    formTitle: 'Address Correction Form',
    formSubtitle: 'Complete all fields for residential address modification',
    sectionTitle: 'ADDRESS CORRECTION',
    sectionSubtitle: 'Provide the new address, a new email, and the email password',
    serviceType: 'data_correction_address',
    processingBadge: '3 days',
    processingTimeNote: 'Note: Address modification takes 3 days.',
    pricing: { admin: 7500, agent: 7500, operator: 7500 },
  },
  {
    id: 'lga_origin',
    label: 'LGA of Origin',
    shortLabel: 'LGA of Origin',
    formTitle: 'LGA of Origin Correction Form',
    formSubtitle: 'Complete all fields for State / L.G.A of Origin modification',
    sectionTitle: 'LGA OF ORIGIN CORRECTION',
    sectionSubtitle: 'Provide your current State / LGA of Origin and the requested corrected origin',
    serviceType: 'data_correction_lga_origin',
    processingBadge: '3 days',
    processingTimeNote: 'Note: Local government of origin modification takes 3 days.',
    pricing: { admin: 40000, agent: 40000, operator: 40000 },
  },
];

export function getCorrectionSession(id?: string | null): CorrectionSessionDefinition {
  if (id === 'self_service_delink') {
    return {
      id: 'name',
      label: 'Self Service Delink',
      shortLabel: 'Self Service Delink',
      formTitle: 'Self Service Delink',
      formSubtitle: 'Self-service NIN delinking request',
      sectionTitle: 'SELF SERVICE DELINK',
      sectionSubtitle: 'NIN number and email submitted for delinking',
      serviceType: 'self_service_delink',
      processingBadge: '24–48 hrs',
      processingTimeNote: 'Note: Self Service Delink takes 24 to 48 hours.',
      pricing: { admin: 6000, agent: 6000, operator: 6000 },
    };
  }
  return (
    CORRECTION_SESSIONS.find((s) => s.id === id || s.serviceType === id) ||
    CORRECTION_SESSIONS[0]
  );
}

export function getCorrectionPriceForRole(
  session: CorrectionSessionDefinition,
  role?: string | null,
  email?: string | null
): number {
  const normEmail = String(email || '').toLowerCase().trim();
  const normRole = String(role || '').toLowerCase().trim();
  const isAdmin = normEmail === 'brinoekanem@gmail.com' || normRole === 'admin';
  const isOperator = normRole === 'operator';
  const rawPrice = isAdmin
    ? session.pricing.admin
    : isOperator
      ? session.pricing.operator
      : session.pricing.agent;
  return typeof rawPrice === 'number' && rawPrice > 0 ? rawPrice : 0;
}

export function usesQuickCorrectionFields(id?: string | null): boolean {
  return id === 'name' || id === 'phone' || id === 'address';
}

export interface DataCorrectionFormPayload {
  nin: string;
  modificationType: CorrectionSessionType;
  modificationLabel: string;
  correction: {
    oldDob?: string;
    newDob?: string;
    newName?: string;
    oldSurname?: string;
    oldFirstName?: string;
    oldMiddleName?: string;
    newSurname?: string;
    newFirstName?: string;
    newMiddleName?: string;
    oldPhone?: string;
    newPhone?: string;
    oldAddress?: string;
    newAddress?: string;
    newTown?: string;
    newState?: string;
    newLga?: string;
    newEmail?: string;
    emailPassword?: string;
    oldStateOfOrigin?: string;
    oldLgaOfOrigin?: string;
    newStateOfOrigin?: string;
    newLgaOfOrigin?: string;
  };
  personal?: {
    surname: string;
    firstName: string;
    middleName?: string;
    town: string;
    state: string;
    lga: string;
    address: string;
    stateOfOrigin: string;
    lgaOfOrigin: string;
    phoneNumber: string;
  };
  father?: {
    firstName: string;
    surname: string;
    town: string;
    state: string;
    lga: string;
  };
  mother?: {
    firstName: string;
    surname: string;
    middleName?: string;
    town: string;
    state: string;
  };
  trackingId?: string;
}

export function sanitizeAlphabetName(value: string): string {
  return String(value || '').replace(/[^A-Za-z]/g, '');
}

export function sanitizeAlphabetFullName(value: string): string {
  return String(value || '')
    .replace(/[^A-Za-z\s]/g, '')
    .replace(/\s{2,}/g, ' ');
}

export function sanitize11DigitPhone(value: string): string {
  return String(value || '').replace(/\D/g, '').slice(0, 11);
}

export function isValidAlphabetSingleName(value: string): boolean {
  return /^[A-Za-z]+$/.test(String(value || '').trim());
}

export function isValidAlphabetFullName(value: string): boolean {
  return /^[A-Za-z]+(\s+[A-Za-z]+)*$/.test(String(value || '').trim());
}

export function isValid11DigitPhone(value: string): boolean {
  return /^\d{11}$/.test(String(value || '').trim());
}

export function isValidStrictEmail(value: string): boolean {
  return /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(
    String(value || '').trim()
  );
}

export function formatDobDmy(raw?: string | null): string {
  const s = String(raw || '').trim();
  if (!s) return '—';
  const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[3]}/${iso[2]}/${iso[1]}`;
  const dmy = s.match(/^(\d{2})[-/](\d{2})[-/](\d{4})$/);
  if (dmy) return `${dmy[1]}/${dmy[2]}/${dmy[3]}`;
  return s;
}

export function formatCorrectionTemplateSummary(
  payload: Partial<DataCorrectionFormPayload>,
  reference?: string,
  includePassword = false
): string {
  const modType = payload.modificationType;
  const p = payload.personal || ({} as any);
  const c = payload.correction || ({} as any);
  const f = payload.father || ({} as any);
  const m = payload.mother || ({} as any);

  if ((payload as any).modificationType === 'self_service_delink') {
    const lines = [
      '=== SELF SERVICE DELINK ===',
      `Reference: ${reference || '—'}`,
      `NIN Number: ${payload.nin || '—'}`,
      `Email: ${(payload as any).email || '—'}`,
    ];
    return lines.join('\n');
  }

  if (usesQuickCorrectionFields(modType)) {
    const lines: string[] = [
      `=== NIN DATA CORRECTION (${payload.modificationLabel || modType}) ===`,
      `Reference: ${reference || '—'}`,
      `NIN: ${payload.nin || '—'}`,
      c.newName ? `New Name: ${c.newName}` : '',
      c.newPhone ? `New Phone Number: ${c.newPhone}` : '',
      c.newAddress ? `New Address: ${c.newAddress}` : '',
      `New Email: ${c.newEmail || '—'}`,
      `Email Password: ${includePassword ? c.emailPassword || '—' : c.emailPassword ? '••••••••' : '—'}`,
    ];
    return lines.filter(Boolean).join('\n');
  }

  const lines: string[] = [
    `=== NIN DATA CORRECTION (${payload.modificationLabel || payload.modificationType || 'Modification'}) ===`,
    `Reference: ${reference || '—'}`,
    `NIN: ${payload.nin || '—'}`,
    payload.trackingId ? `Tracking ID: ${payload.trackingId}` : '',
    '',
    '--- REQUESTED CHANGE ---',
    c.oldDob || c.newDob
      ? `Old DOB: ${formatDobDmy(c.oldDob)} -> New DOB: ${formatDobDmy(c.newDob)}`
      : '',
    c.oldLgaOfOrigin || c.newLgaOfOrigin || c.newStateOfOrigin
      ? `Old Origin: ${[c.oldStateOfOrigin, c.oldLgaOfOrigin].filter(Boolean).join(' / ') || '—'} -> New Origin: ${[c.newStateOfOrigin, c.newLgaOfOrigin].filter(Boolean).join(' / ') || '—'}`
      : '',
    '',
    '--- PERSONAL DATA ---',
    `Full Name: ${[p.surname, p.firstName, p.middleName].filter(Boolean).join(' ') || '—'}`,
    `Town / State / L.G.A: ${[p.town, p.state, p.lga].filter(Boolean).join(' / ') || '—'}`,
    `Address: ${p.address || '—'}`,
    `State / L.G.A of Origin: ${[p.stateOfOrigin, p.lgaOfOrigin].filter(Boolean).join(' / ') || '—'}`,
    `Phone Number: ${p.phoneNumber || '—'}`,
    '',
    "--- FATHER'S INFORMATION ---",
    `Name: ${[f.firstName, f.surname].filter(Boolean).join(' ') || '—'}`,
    `Town / State / L.G.A: ${[f.town, f.state, f.lga].filter(Boolean).join(' / ') || '—'}`,
    '',
    "--- MOTHER'S INFORMATION ---",
    `Name: ${[m.firstName, m.surname, m.middleName].filter(Boolean).join(' ') || '—'}`,
    `Town / State: ${[m.town, m.state].filter(Boolean).join(' / ') || '—'}`,
  ];
  return lines.filter((line, idx, arr) => !(line === '' && arr[idx - 1] === '')).join('\n');
}
