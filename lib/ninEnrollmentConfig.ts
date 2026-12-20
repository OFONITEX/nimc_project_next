export type EnrollmentCategoryId = 'child' | 'adult';

export interface EnrollmentCategoryDef {
  id: EnrollmentCategoryId;
  title: string;
  shortLabel: string;
  ageRuleLabel: string;
  serviceType: string;
  baseFee: number;
  subtitle: string;
}

export const IPE_CLEARANCE_SURCHARGE = 3000;

export const ENROLLMENT_CATEGORIES: EnrollmentCategoryDef[] = [
  {
    id: 'child',
    title: 'Child Enrollment',
    shortLabel: 'Child (Below 16 yrs)',
    ageRuleLabel: 'Below 16 years',
    serviceType: 'nin_enrollment_child',
    baseFee: 20000,
    subtitle: 'For applicants aged below 16 years (non-appearance enrollment)',
  },
  {
    id: 'adult',
    title: 'Adult Enrollment',
    shortLabel: 'Adult (16 yrs & above)',
    ageRuleLabel: '16 years & above',
    serviceType: 'nin_enrollment_adult',
    baseFee: 30000,
    subtitle: 'For applicants aged 16 years and above (non-appearance enrollment)',
  },
];

export function getEnrollmentCategory(id?: string | null): EnrollmentCategoryDef {
  const clean = String(id || '').toLowerCase().trim();
  return (
    ENROLLMENT_CATEGORIES.find((c) => c.id === clean || c.serviceType === clean) ||
    ENROLLMENT_CATEGORIES[0]
  );
}

export function getEnrollmentCostBreakdown(
  categoryId: EnrollmentCategoryId,
  hasPreviousNin: boolean
): { baseFee: number; ipeFee: number; total: number } {
  const cat = getEnrollmentCategory(categoryId);
  const baseFee = cat.baseFee;
  const ipeFee = hasPreviousNin ? IPE_CLEARANCE_SURCHARGE : 0;
  return { baseFee, ipeFee, total: baseFee + ipeFee };
}

/**
 * Calculates exact completed years of age from an ISO date string (YYYY-MM-DD).
 * Returns null if the date is invalid or in the future.
 */
export function calculateAgeYears(isoDate?: string | null): number | null {
  const m = String(isoDate || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const year = parseInt(m[1], 10);
  const month = parseInt(m[2], 10) - 1;
  const day = parseInt(m[3], 10);
  const dob = new Date(year, month, day);
  if (dob.getFullYear() !== year || dob.getMonth() !== month || dob.getDate() !== day) {
    return null;
  }
  const today = new Date();
  if (dob.getTime() > today.getTime()) return null;

  let age = today.getFullYear() - year;
  const monthDiff = today.getMonth() - month;
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < day)) {
    age--;
  }
  return age >= 0 ? age : null;
}

export function formatEnrollmentTemplateSummary(row: any): string {
  const d = row?.enrollment_details || {};
  const p = d.personal || {};
  const f = d.father || {};
  const m = d.mother || {};
  const cat = getEnrollmentCategory(d.categoryId || row?.service_type);

  const lines: string[] = [
    `=== NIN APPEARANCE ENROLLMENT (${cat.title.toUpperCase()}) ===`,
    `Reference: ${row?.reference || '—'}`,
    `Category: ${cat.title} (${cat.ageRuleLabel})`,
    `Date of Birth: ${d.dateOfBirthFormatted || d.dateOfBirth || '—'}${d.ageYears !== undefined && d.ageYears !== null ? ` (Age: ${d.ageYears} yrs)` : ''}`,
    `Previous NIN Done Before?: ${d.hasPreviousNin ? 'YES (+₦3,000 IPE Clearance)' : 'NO (First-Time Enrollment)'}`,
  ];
  if (d.previousNin) lines.push(`Previous NIN: ${d.previousNin}`);
  if (d.trackingId) lines.push(`Tracking ID: ${d.trackingId}`);

  lines.push(
    '',
    '--- FEE BREAKDOWN ---',
    `Base Fee: ₦${Number(d.baseFee ?? cat.baseFee).toLocaleString('en-NG')}`,
    `IPE Clearance Surcharge: ₦${Number(d.ipeFee ?? (d.hasPreviousNin ? IPE_CLEARANCE_SURCHARGE : 0)).toLocaleString('en-NG')}`,
    `Total Charged: ₦${Number(row?.amount_charged ?? d.totalFee ?? cat.baseFee).toLocaleString('en-NG')}`,
    '',
    '--- PERSONAL DATA ---',
    `Surname: ${p.surname || '—'}`,
    `First Name: ${p.firstName || '—'}`,
    `Middle Name: ${p.middleName || '—'}`,
    `Town: ${p.town || '—'}`,
    `State: ${p.state || '—'}`,
    `L.G.A: ${p.lga || '—'}`,
    `Address: ${p.address || '—'}`,
    `State of Origin: ${p.stateOfOrigin || '—'}`,
    `L.G.A of Origin: ${p.lgaOfOrigin || '—'}`,
    `Phone Number: ${p.phoneNumber || '—'}`,
    '',
    "--- FATHER'S INFORMATION ---",
    `First Name: ${f.firstName || '—'}`,
    `Surname: ${f.surname || '—'}`,
    `Town: ${f.town || '—'}`,
    `State: ${f.state || '—'}`,
    `L.G.A: ${f.lga || '—'}`,
    '',
    "--- MOTHER'S INFORMATION ---",
    `First Name: ${m.firstName || '—'}`,
    `Surname: ${m.surname || '—'}`,
    `Middle Name: ${m.middleName || '—'}`,
    `Town: ${m.town || '—'}`,
    `State: ${m.state || '—'}`,
  );

  return lines.join('\n');
}
