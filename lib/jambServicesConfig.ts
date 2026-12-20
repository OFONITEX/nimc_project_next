import { isValid11DigitPhone, isValidAlphabetFullName } from './dataCorrectionConfig';

export type JambServiceId =
  | 'result_slip'
  | 'admission_letter'
  | 'course_institution'
  | 'olevel_upload';

export interface JambServiceDef {
  id: JambServiceId;
  title: string;
  shortLabel: string;
  headingTitle: string;
  serviceType: string;
  subtitle: string;
  durationNote: string;
  /** Fixed price (NGN) charged uniformly across Admin, Agent, and Operator accounts. */
  price: number;
  prices: {
    admin: number;
    agent: number;
    operator: number;
  };
  capsNotice?: string;
}

/**
 * Fixed pricing (NGN) for JAMB Services across all account categories (Admin, Agent, and Operator).
 */
export const JAMB_SERVICES: JambServiceDef[] = [
  {
    id: 'result_slip',
    title: 'Original Result Slip',
    shortLabel: 'Result Print out',
    headingTitle: 'Result Print out',
    serviceType: 'jamb_result_slip',
    subtitle: 'Original JAMB UTME / DE Result Slip print out with candidate photo (PDF)',
    durationNote: 'Delivered within 1 to 24 hours via Admin Desk',
    price: 2500,
    prices: {
      admin: 2500,
      agent: 2500,
      operator: 2500,
    },
  },
  {
    id: 'admission_letter',
    title: 'JAMB Admission Letter',
    shortLabel: 'Admission Print out',
    headingTitle: 'Admission Print out',
    serviceType: 'jamb_admission_letter',
    subtitle: 'Official JAMB Admission Letter print out (Candidate & Institution copies PDF)',
    durationNote: 'Delivered within 1 to 24 hours after CAPS verification',
    price: 2500,
    prices: {
      admin: 2500,
      agent: 2500,
      operator: 2500,
    },
    capsNotice:
      'Make sure you accepted the admission in your CAPS before submitting the request. To accept your JAMB admission via SMS, send ACCEPT followed by your JAMB Registration Number to 55019 or 66019.',
  },
  {
    id: 'course_institution',
    title: 'Change of Course / Institution',
    shortLabel: 'Course / Institution',
    headingTitle: 'Change of Course / Institution',
    serviceType: 'jamb_course_institution',
    subtitle: 'Submit JAMB change of institution and/or preferred course request',
    durationNote: 'Processed within 24 to 48 hours depending on JAMB portal',
    price: 4000,
    prices: {
      admin: 4000,
      agent: 4000,
      operator: 4000,
    },
  },
  {
    id: 'olevel_upload',
    title: "O'Level Result Upload",
    shortLabel: "O'Level Upload",
    headingTitle: "O'Level Result Upload (WAEC / NECO)",
    serviceType: 'jamb_olevel_upload',
    subtitle: "Upload WAEC / NECO / NABTEB O'Level results onto candidate JAMB CAPS portal",
    durationNote: 'Processed within 24 hours depending on JAMB CAPS network',
    price: 1500,
    prices: {
      admin: 1500,
      agent: 1500,
      operator: 1500,
    },
  },
];

export const JAMB_YEARS: string[] = Array.from({ length: 27 }, (_, idx) => String(2026 - idx));

export function getJambService(id?: string): JambServiceDef {
  return JAMB_SERVICES.find((s) => s.id === id) || JAMB_SERVICES[0];
}

export function getJambServiceByType(serviceType?: string): JambServiceDef | undefined {
  const clean = String(serviceType || '').toLowerCase().trim();
  return JAMB_SERVICES.find((s) => s.serviceType === clean);
}

export function getJambPriceForRole(
  svc: JambServiceDef,
  _role?: string | null,
  _email?: string | null
): number {
  return svc.price;
}

export function isValidJambProfileOrReg(val: string): boolean {
  const clean = String(val || '').replace(/\s+/g, '').trim();
  return /^[A-Za-z0-9]{8,20}$/.test(clean);
}

export function formatJambTemplateSummary(row: any): string {
  const d = row?.jamb_details || {};
  const lines: string[] = [
    `Service: ${d.serviceTitle || getJambServiceByType(row?.service_type)?.title || row?.service_type || 'JAMB Service'}`,
    `Reference: ${row?.reference || '—'}`,
    `Full Name: ${d.fullName || row?.first_name || '—'}`,
  ];

  if (d.profileOrRegNo || row?.query_value) {
    lines.push(`Profile Code / JAMB REG No: ${d.profileOrRegNo || row?.query_value}`);
  }
  if (d.nin) lines.push(`NIN Number: ${d.nin}`);
  if (d.phoneNumber) lines.push(`Phone Number: ${d.phoneNumber}`);
  if (d.jambYear) lines.push(`JAMB Year: ${d.jambYear}`);
  if (d.firstChoiceInstitution) lines.push(`1st Choice Institution: ${d.firstChoiceInstitution}`);
  if (d.firstChoiceCourse) lines.push(`1st Choice Course: ${d.firstChoiceCourse}`);
  if (d.secondChoiceInstitution) lines.push(`2nd Choice Institution: ${d.secondChoiceInstitution}`);
  if (d.secondChoiceCourse) lines.push(`2nd Choice Course: ${d.secondChoiceCourse}`);
  if (d.examType) lines.push(`Exam Type: ${d.examType}${d.sittingType ? ` (${d.sittingType})` : ''}`);
  if (d.examNumber) lines.push(`Exam Number: ${d.examNumber}`);
  if (d.examYear) lines.push(`Exam Year: ${d.examYear}`);

  return lines.join('\n');
}

export function getJambDeliverable(row: any): { dataUrl: string; fileName: string } | null {
  const del = row?.jamb_details?.deliverable;
  if (del?.dataUrl && typeof del.dataUrl === 'string') {
    return {
      dataUrl: del.dataUrl,
      fileName: del.fileName || `${row?.reference || 'jamb_document'}.pdf`,
    };
  }
  if (row?.download_url && typeof row.download_url === 'string') {
    return {
      dataUrl: row.download_url,
      fileName: `${row?.reference || 'jamb_document'}.pdf`,
    };
  }
  return null;
}

export { isValidAlphabetFullName, isValid11DigitPhone };
