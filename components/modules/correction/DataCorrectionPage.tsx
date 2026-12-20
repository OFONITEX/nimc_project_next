'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  AlertCircle,
  Clock,
  RefreshCw,
  Upload,
  X,
  Eye,
  FileEdit,
  ShieldCheck,
  User,
  Users,
  ArrowRight,
  Copy,
  Check,
  EyeOff,
  Lock,
} from 'lucide-react';
import { ContentWidthContainer } from '@/components/ui/molecules/ContentWidthContainer';
import { Input } from '@/components/ui/atoms/Input';
import { useAppDispatch, useAppSelector } from '@/redux/hooks';
import { updateWalletBalance } from '@/redux/slices/authSlice';
import { formatMoney } from '@/helpers/format/formatMoney';
import { supabase } from '@/lib/supabase/client';
import { ServicePaymentConnector } from '@/components/modules/fund/ServicePaymentConnector';
import { NIGERIA_STATE_NAMES, getLgasForState } from '@/lib/nigeriaStatesLgas';
import {
  CORRECTION_SESSIONS,
  CorrectionSessionType,
  formatCorrectionTemplateSummary,
  formatDobDmy,
  getCorrectionPriceForRole,
  getCorrectionSession,
  isValid11DigitPhone,
  isValidAlphabetFullName,
  isValidAlphabetSingleName,
  isValidStrictEmail,
  sanitize11DigitPhone,
  sanitizeAlphabetFullName,
  sanitizeAlphabetName,
  usesQuickCorrectionFields,
} from '@/lib/dataCorrectionConfig';

const MONTHS_SHORT = [
  { val: '01', label: '01 - Jan' },
  { val: '02', label: '02 - Feb' },
  { val: '03', label: '03 - Mar' },
  { val: '04', label: '04 - Apr' },
  { val: '05', label: '05 - May' },
  { val: '06', label: '06 - Jun' },
  { val: '07', label: '07 - Jul' },
  { val: '08', label: '08 - Aug' },
  { val: '09', label: '09 - Sep' },
  { val: '10', label: '10 - Oct' },
  { val: '11', label: '11 - Nov' },
  { val: '12', label: '12 - Dec' },
];

const CURRENT_YEAR = new Date().getFullYear();
const DOB_YEARS = Array.from({ length: CURRENT_YEAR - 1920 + 1 }, (_, i) => String(CURRENT_YEAR - i));

function getMaxDaysInMonth(monthStr: string, yearStr: string): number {
  const m = parseInt(monthStr || '1', 10);
  const y = parseInt(yearStr || '2000', 10);
  if (m === 2) {
    const isLeap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
    return isLeap ? 29 : 28;
  }
  if ([4, 6, 9, 11].includes(m)) return 30;
  return 31;
}

function DobDayMonthYearInput({
  value,
  onChange,
  required,
}: {
  value: string;
  onChange: (isoDate: string) => void;
  required?: boolean;
}) {
  const containerRef = React.useRef<HTMLDivElement | null>(null);
  const [isOpen, setIsOpen] = React.useState(false);
  const [textVal, setTextVal] = React.useState('');
  const [viewMonth, setViewMonth] = React.useState<number>(new Date().getMonth()); // 0..11
  const [viewYear, setViewYear] = React.useState<number>(1995);

  // Sync external YYYY-MM-DD value -> DD/MM/YYYY single-box display
  React.useEffect(() => {
    const m = String(value || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (m) {
      setTextVal(`${m[3]}/${m[2]}/${m[1]}`);
      setViewYear(parseInt(m[1], 10));
      setViewMonth(Math.max(0, Math.min(11, parseInt(m[2], 10) - 1)));
    } else if (!value) {
      setTextVal('');
    }
  }, [value]);

  // Close dropdown on outside click
  React.useEffect(() => {
    if (!isOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [isOpen]);

  const handleTextChange = (raw: string) => {
    const digits = raw.replace(/\D/g, '').slice(0, 8);
    let formatted = digits;
    if (digits.length > 4) {
      formatted = `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
    } else if (digits.length > 2) {
      formatted = `${digits.slice(0, 2)}/${digits.slice(2)}`;
    }
    setTextVal(formatted);

    if (digits.length === 8) {
      const dd = digits.slice(0, 2);
      const mm = digits.slice(2, 4);
      const yyyy = digits.slice(4, 8);
      const mNum = parseInt(mm, 10);
      const dNum = parseInt(dd, 10);
      const yNum = parseInt(yyyy, 10);
      const maxD = getMaxDaysInMonth(mm, yyyy);
      if (mNum >= 1 && mNum <= 12 && dNum >= 1 && dNum <= maxD && yNum >= 1920 && yNum <= CURRENT_YEAR) {
        onChange(`${yyyy}-${mm}-${dd}`);
        setViewYear(yNum);
        setViewMonth(mNum - 1);
        return;
      }
    }
    if (value) onChange('');
  };

  const monthStr = String(viewMonth + 1).padStart(2, '0');
  const yearStr = String(viewYear);
  const daysInViewMonth = getMaxDaysInMonth(monthStr, yearStr);
  const firstWeekday = new Date(viewYear, viewMonth, 1).getDay(); // 0=Sun..6=Sat
  const isCompleteInvalid =
    textVal.replace(/\D/g, '').length === 8 && !value;

  const shiftMonth = (delta: number) => {
    let m = viewMonth + delta;
    let y = viewYear;
    if (m < 0) {
      m = 11;
      y = Math.max(1920, y - 1);
    } else if (m > 11) {
      m = 0;
      y = Math.min(CURRENT_YEAR, y + 1);
    }
    setViewMonth(m);
    setViewYear(y);
  };

  const selectedMatch = String(value || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const selDay = selectedMatch ? parseInt(selectedMatch[3], 10) : null;
  const selMonth = selectedMatch ? parseInt(selectedMatch[2], 10) - 1 : null;
  const selYear = selectedMatch ? parseInt(selectedMatch[1], 10) : null;

  return (
    <div ref={containerRef} className="relative w-fit max-w-full">
      <div className="relative inline-flex items-center w-[156px] max-w-full">
        <Input
          type="text"
          inputMode="numeric"
          maxLength={10}
          value={textVal}
          onChange={(e) => handleTextChange(e.target.value)}
          placeholder="dd/mm/yyyy"
          className={`h-9 w-full bg-white pr-8 text-xs font-mono tracking-wide border-gray-200 focus:border-[#008751] ${isCompleteInvalid ? 'border-red-400 focus:border-red-500' : ''
            }`}
          required={required}
        />
        <button
          type="button"
          onClick={() => setIsOpen((v) => !v)}
          aria-label="Open date dropdown calendar"
          className="absolute right-1.5 inline-flex h-7 w-7 items-center justify-center rounded-md text-gray-500 hover:bg-emerald-50 hover:text-[#008751] transition-colors cursor-pointer"
        >
          <Calendar className="h-4 w-4" />
        </button>
      </div>

      {isCompleteInvalid && (
        <p className="text-[10px] font-semibold text-red-600 mt-1">
          Enter a valid date in dd/mm/yyyy format (e.g. 14/05/1996).
        </p>
      )}

      {isOpen && (
        <div className="absolute left-0 top-full z-40 mt-1.5 w-64 rounded-xl border border-gray-200 bg-white p-3 shadow-xl">
          {/* Month & Year selectors inside dropdown */}
          <div className="flex items-center justify-between gap-1.5 mb-2.5">
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              className="h-7 w-7 rounded-md border border-gray-200 text-xs font-bold text-gray-600 hover:bg-gray-50 cursor-pointer"
              aria-label="Previous month"
            >
              ‹
            </button>
            <div className="flex items-center gap-1 flex-1 min-w-0">
              <select
                value={monthStr}
                onChange={(e) => setViewMonth(parseInt(e.target.value, 10) - 1)}
                className="h-7 flex-1 min-w-0 rounded-md border border-gray-200 bg-white px-1.5 text-[11px] font-semibold text-gray-800 focus:border-[#008751] focus:outline-none"
              >
                {MONTHS_SHORT.map((m) => (
                  <option key={m.val} value={m.val}>
                    {m.label.split(' - ')[1]}
                  </option>
                ))}
              </select>
              <select
                value={yearStr}
                onChange={(e) => setViewYear(parseInt(e.target.value, 10))}
                className="h-7 w-[68px] rounded-md border border-gray-200 bg-white px-1.5 text-[11px] font-semibold text-gray-800 focus:border-[#008751] focus:outline-none"
              >
                {DOB_YEARS.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              onClick={() => shiftMonth(1)}
              className="h-7 w-7 rounded-md border border-gray-200 text-xs font-bold text-gray-600 hover:bg-gray-50 cursor-pointer"
              aria-label="Next month"
            >
              ›
            </button>
          </div>

          {/* Weekday headers */}
          <div className="grid grid-cols-7 gap-0.5 text-center text-[10px] font-bold text-gray-400 mb-1">
            {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((w) => (
              <div key={w} className="py-0.5">{w}</div>
            ))}
          </div>

          {/* Day grid */}
          <div className="grid grid-cols-7 gap-0.5 text-center">
            {Array.from({ length: firstWeekday }, (_, i) => (
              <div key={`pad-${i}`} />
            ))}
            {Array.from({ length: daysInViewMonth }, (_, idx) => {
              const dNum = idx + 1;
              const isSelected =
                selDay === dNum && selMonth === viewMonth && selYear === viewYear;
              return (
                <button
                  key={dNum}
                  type="button"
                  onClick={() => {
                    const dPadded = String(dNum).padStart(2, '0');
                    setTextVal(`${dPadded}/${monthStr}/${yearStr}`);
                    onChange(`${yearStr}-${monthStr}-${dPadded}`);
                    setIsOpen(false);
                  }}
                  className={`h-7 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${isSelected
                    ? 'bg-[#008751] text-white font-bold shadow-2xs'
                    : 'text-gray-700 hover:bg-emerald-50 hover:text-[#008751]'
                    }`}
                >
                  {dNum}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

const dropdownCls =
  'h-9 w-full rounded-md border border-gray-200 bg-white px-2.5 text-xs text-gray-900 focus:border-[#008751] focus:outline-none focus:ring-1 focus:ring-[#008751] disabled:bg-gray-50 disabled:text-gray-400';

function StateSelect({
  value,
  onChange,
  placeholder = 'Select State / FCT',
  required,
}: {
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
  required?: boolean;
}) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={dropdownCls}
      required={required}
    >
      <option value="">{placeholder}</option>
      {NIGERIA_STATE_NAMES.map((st) => (
        <option key={st} value={st}>
          {st}
        </option>
      ))}
    </select>
  );
}

function LgaSelect({
  selectedState,
  value,
  onChange,
  placeholder = 'Select L.G.A',
  required,
}: {
  selectedState: string;
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
  required?: boolean;
}) {
  const lgas = React.useMemo(() => getLgasForState(selectedState), [selectedState]);
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      disabled={!selectedState || lgas.length === 0}
      className={dropdownCls}
      required={required}
    >
      <option value="">
        {!selectedState ? 'Select State first' : placeholder}
      </option>
      {lgas.map((l) => (
        <option key={l} value={l}>
          {l}
        </option>
      ))}
    </select>
  );
}

async function compressPassportImage(file: File): Promise<string> {
  if (file.size > 2 * 1024 * 1024) {
    throw new Error('Passport photograph must not exceed 2 MB.');
  }
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed reading image file'));
    reader.readAsDataURL(file);
  });

  // Resize/compress client-side to keep Supabase storage lightweight
  return await new Promise<string>((resolve) => {
    const img = new Image();
    img.onload = () => {
      const maxDim = 540;
      let { width, height } = img;
      if (width > maxDim || height > maxDim) {
        if (width > height) {
          height = Math.round((height * maxDim) / width);
          width = maxDim;
        } else {
          width = Math.round((width * maxDim) / height);
          height = maxDim;
        }
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(dataUrl);
        return;
      }
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(img, 0, 0, width, height);
      resolve(canvas.toDataURL('image/jpeg', 0.82));
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

function getCorrectionStatusBadge(status?: string, refunded?: boolean) {
  const s = String(status || 'pending').toLowerCase().trim();
  if (refunded || s === 'refunded') {
    return (
      <span className="inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold bg-[#f3e8ff] text-[#7e22ce] border border-[#e9d5ff]">
        Refunded
      </span>
    );
  }
  if (s === 'completed' || s === 'cleared') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold bg-[#dcfce7] text-[#15803d] border border-[#86efac]">
        <CheckCircle2 className="h-3 w-3 shrink-0" />
        Cleared
      </span>
    );
  }
  if (s === 'processing' || s === 'in_progress') {
    return (
      <span className="inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold bg-[#e0f2fe] text-[#0369a1] border border-[#bae6fd]">
        Processing
      </span>
    );
  }
  if (s === 'rejected' || s === 'failed') {
    return (
      <span className="inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold bg-[#fee2e2] text-[#b91c1c] border border-[#fecaca]">
        Rejected
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold bg-[#fef3c7] text-[#b45309] border border-[#fde68a]">
      Pending
    </span>
  );
}

function resolveCorrectionApplicantName(row: any): string {
  const p = row?.correction_details?.personal || {};
  const personalName = [p.surname, p.firstName, p.middleName]
    .filter((x: any) => typeof x === 'string' && x.trim())
    .join(' ')
    .trim();
  if (personalName) return personalName;

  const dbName = [row?.last_name, row?.first_name, row?.middle_name]
    .filter((x: any) => typeof x === 'string' && x.trim())
    .join(' ')
    .trim();
  if (dbName) return dbName;

  const targetNewName = String(row?.correction_details?.correction?.newName || '').trim();
  if (targetNewName) return targetNewName;

  return row?.user_email || '—';
}

function resolveCorrectionChangeSummary(row: any): string {
  const c = row?.correction_details?.correction || {};
  const st = String(row?.service_type || '').toLowerCase();
  if (st.includes('dob') && (c.oldDob || c.newDob)) {
    return `${formatDobDmy(c.oldDob)} → ${formatDobDmy(c.newDob)}`;
  }
  if (st.includes('name') && c.newName) return `New Name: ${c.newName}`;
  if (st.includes('phone') && c.newPhone) return `New Phone: ${c.newPhone}`;
  if (st.includes('address') && c.newAddress) return `New Address: ${c.newAddress}`;
  if (st.includes('lga_origin') && (c.newStateOfOrigin || c.newLgaOfOrigin)) {
    const prev = [c.oldStateOfOrigin, c.oldLgaOfOrigin].filter(Boolean).join(' / ');
    const next = [c.newStateOfOrigin, c.newLgaOfOrigin].filter(Boolean).join(' / ');
    return prev ? `${prev} → ${next}` : next;
  }
  if (st.includes('delink') && row?.correction_details?.email) {
    return `Email: ${row.correction_details.email}`;
  }
  return '—';
}

const MONTH_NAME_MAP: Record<string, string> = {
  jan: '01', january: '01',
  feb: '02', february: '02',
  mar: '03', march: '03',
  apr: '04', april: '04',
  may: '05',
  jun: '06', june: '06',
  jul: '07', july: '07',
  aug: '08', august: '08',
  sep: '09', sept: '09', september: '09',
  oct: '10', october: '10',
  nov: '11', november: '11',
  dec: '12', december: '12',
};

function cleanNinValue(val: unknown): string {
  if (val === null || val === undefined) return '';
  const s = String(val).trim();
  if (!s || s === '—' || s === '-' || /^n\/?a$/i.test(s) || s === 'null' || s === 'undefined') {
    return '';
  }
  return s;
}

function parseNinDobToIso(raw?: string): string {
  const s = cleanNinValue(raw);
  if (!s) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const isoPrefix = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (isoPrefix) {
    return `${isoPrefix[1]}-${isoPrefix[2].padStart(2, '0')}-${isoPrefix[3].padStart(2, '0')}`;
  }
  const dmyNum = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (dmyNum) {
    return `${dmyNum[3]}-${dmyNum[2].padStart(2, '0')}-${dmyNum[1].padStart(2, '0')}`;
  }
  const dmyAlpha = s.match(/^(\d{1,2})[-\s]([A-Za-z]+)[-\s](\d{4})$/);
  if (dmyAlpha) {
    const mm = MONTH_NAME_MAP[dmyAlpha[2].toLowerCase()];
    if (mm) return `${dmyAlpha[3]}-${mm}-${dmyAlpha[1].padStart(2, '0')}`;
  }
  return '';
}

function matchCanonicalState(raw?: string): string {
  const clean = cleanNinValue(raw).replace(/\s+state$/i, '').trim().toLowerCase();
  if (!clean) return '';
  if (clean.includes('abuja') || clean === 'fct') {
    return NIGERIA_STATE_NAMES.find((s) => s.toLowerCase().includes('fct')) || '';
  }
  return NIGERIA_STATE_NAMES.find((s) => s.toLowerCase() === clean) || '';
}

function matchCanonicalLga(canonicalState: string, rawLga?: string): string {
  const clean = cleanNinValue(rawLga).toLowerCase();
  if (!canonicalState || !clean) return '';
  const lgas = getLgasForState(canonicalState);
  return (
    lgas.find((l) => l.toLowerCase() === clean) ||
    lgas.find((l) => l.toLowerCase().includes(clean) || clean.includes(l.toLowerCase())) ||
    ''
  );
}

export function DataCorrectionPage() {
  const dispatch = useAppDispatch();
  const currentUser = useAppSelector((state) => state.auth.currentUser);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  const [nin, setNin] = React.useState('');
  const [modType, setModType] = React.useState<CorrectionSessionType>('dob_under_5');

  // Specific correction target fields
  const [oldDob, setOldDob] = React.useState('');
  const [newDob, setNewDob] = React.useState('');
  const [newName, setNewName] = React.useState('');
  const [newPhone, setNewPhone] = React.useState('');
  const [newAddress, setNewAddress] = React.useState('');
  const [newEmail, setNewEmail] = React.useState('');
  const [emailPassword, setEmailPassword] = React.useState('');
  const [showEmailPass, setShowEmailPass] = React.useState(false);
  const [oldStateOfOrigin, setOldStateOfOrigin] = React.useState('');
  const [oldLgaOfOrigin, setOldLgaOfOrigin] = React.useState('');
  const [newStateOfOrigin, setNewStateOfOrigin] = React.useState('');
  const [newLgaOfOrigin, setNewLgaOfOrigin] = React.useState('');

  // Personal Data
  const [surname, setSurname] = React.useState('');
  const [firstName, setFirstName] = React.useState('');
  const [middleName, setMiddleName] = React.useState('');
  const [town, setTown] = React.useState('');
  const [state, setState] = React.useState('');
  const [lga, setLga] = React.useState('');
  const [address, setAddress] = React.useState('');
  const [stateOfOrigin, setStateOfOrigin] = React.useState('');
  const [lgaOfOrigin, setLgaOfOrigin] = React.useState('');
  const [phoneNumber, setPhoneNumber] = React.useState('');

  // Father's Information
  const [fatherFirstName, setFatherFirstName] = React.useState('');
  const [fatherSurname, setFatherSurname] = React.useState('');
  const [fatherTown, setFatherTown] = React.useState('');
  const [fatherState, setFatherState] = React.useState('');
  const [fatherLga, setFatherLga] = React.useState('');

  // Mother's Information
  const [motherFirstName, setMotherFirstName] = React.useState('');
  const [motherSurname, setMotherSurname] = React.useState('');
  const [motherMiddleName, setMotherMiddleName] = React.useState('');
  const [motherTown, setMotherTown] = React.useState('');
  const [motherState, setMotherState] = React.useState('');

  // Tracking & Passport
  const [trackingId, setTrackingId] = React.useState('');
  const [passportPhoto, setPassportPhoto] = React.useState('');
  const [photoName, setPhotoName] = React.useState('');

  // Submission & History
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [statusMsg, setStatusMsg] = React.useState<{
    type: 'success' | 'error';
    text: string;
    ref?: string;
  } | null>(null);
  const [historyRows, setHistoryRows] = React.useState<any[]>([]);
  const [isRefreshing, setIsRefreshing] = React.useState(false);
  const [detailModal, setDetailModal] = React.useState<any | null>(null);
  const [copiedRef, setCopiedRef] = React.useState(false);

  // 3-step NIN Modification Agreement + Mandatory NIN Verification gate
  // Local dev bypasses Agreement & Step 1 NIN Verification so data pages can be inspected directly;
  // production builds (NODE_ENV === 'production') automatically enforce the full gate live.
  const isLocalDirectPreview = process.env.NODE_ENV === 'development';
  const [stage, setStage] = React.useState<'agreement' | 'verify_nin' | 'modification_form'>(
    isLocalDirectPreview ? 'modification_form' : 'agreement'
  );
  const agreementScrollRef = React.useRef<HTMLDivElement | null>(null);
  const [hasScrolledAgreementToBottom, setHasScrolledAgreementToBottom] = React.useState(false);

  const checkAgreementScroll = React.useCallback(() => {
    const el = agreementScrollRef.current;
    if (!el) return;
    if (el.scrollTop + el.clientHeight >= el.scrollHeight - 12) {
      setHasScrolledAgreementToBottom(true);
    }
  }, []);

  React.useEffect(() => {
    if (stage !== 'agreement') {
      setHasScrolledAgreementToBottom(false);
      return;
    }
    setHasScrolledAgreementToBottom(false);
    const rafId = window.requestAnimationFrame(checkAgreementScroll);
    window.addEventListener('resize', checkAgreementScroll);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', checkAgreementScroll);
    };
  }, [stage, checkAgreementScroll]);
  const [verifyNinInput, setVerifyNinInput] = React.useState('');
  const [isVerifyingNin, setIsVerifyingNin] = React.useState(false);
  const [verifyErrorMsg, setVerifyErrorMsg] = React.useState<string | null>(null);
  const [verifyPaySignal, setVerifyPaySignal] = React.useState(0);
  const [submitPaySignal, setSubmitPaySignal] = React.useState(0);
  const [verifiedNin, setVerifiedNin] = React.useState('');
  const [verifiedRecord, setVerifiedRecord] = React.useState<{
    fullName: string;
    firstname?: string;
    middlename?: string;
    surname?: string;
    birthdate?: string;
    gender?: string;
    phone?: string;
    trackingId?: string;
    address?: string;
    residenceState?: string;
    residenceLga?: string;
    photo?: string;
    pdfUrl?: string;
    amountCharged?: number;
  } | null>(null);

  const normalizedEmail = (currentUser?.email || '').toLowerCase().trim();
  const userRole = (currentUser?.role || 'operator').toLowerCase();
  const isAdminUser = normalizedEmail === 'brinoekanem@gmail.com' || userRole === 'admin';
  const verifyNinCost = isAdminUser
    ? 100
    : currentUser?.agent_nin_price && Number(currentUser.agent_nin_price) > 0
      ? Number(currentUser.agent_nin_price)
      : userRole === 'agent'
        ? 150
        : 200;

  const walletBalanceNum = Number(currentUser?.wallet_balance ?? 0);
  const formatNairaTwoDecimals = (val: number) =>
    `₦${Number(val || 0).toLocaleString('en-NG', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;

  const activeSession = getCorrectionSession(modType);
  const isQuickMode = usesQuickCorrectionFields(modType);
  const activeCost = getCorrectionPriceForRole(
    activeSession,
    currentUser?.role,
    currentUser?.email
  );

  const loadHistory = React.useCallback(async () => {
    try {
      if (!currentUser?.id && !currentUser?.email) {
        setHistoryRows([]);
        return;
      }
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token;
      const resp = await fetch('/api/corrections', {
        cache: 'no-store',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (resp.ok) {
        const json = await resp.json();
        if (json?.success && Array.isArray(json.rows)) {
          setHistoryRows(json.rows);
        }
      }
    } catch (e) {
      console.warn('Correction history load error:', e);
    }
  }, [currentUser?.id, currentUser?.email]);

  React.useEffect(() => {
    loadHistory();
    const interval = setInterval(loadHistory, isLocalDirectPreview ? 3000 : 15000);
    const onFocus = () => loadHistory();
    window.addEventListener('focus', onFocus);
    return () => {
      clearInterval(interval);
      window.removeEventListener('focus', onFocus);
    };
  }, [loadHistory, isLocalDirectPreview]);

  React.useEffect(() => {
    if (!currentUser?.id && !currentUser?.email) return;
    const channel = supabase
      .channel(`corrections-live-${currentUser?.id || 'user'}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'verification_history' },
        (payload: any) => {
          const rec = payload?.new || payload?.old;
          if (!rec || String(rec.service_type || '').startsWith('data_correction')) {
            loadHistory();
          }
        }
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [currentUser?.id, currentUser?.email, loadHistory]);

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressPassportImage(file);
      setPassportPhoto(compressed);
      setPhotoName(file.name);
      setStatusMsg(null);
    } catch (err: any) {
      setStatusMsg({ type: 'error', text: err?.message || 'Invalid image file.' });
    }
  };

  const resetFormFields = () => {
    setOldDob('');
    setNewDob('');
    setNewName('');
    setNewPhone('');
    setNewAddress('');
    setNewEmail('');
    setEmailPassword('');
    setShowEmailPass(false);
    setOldStateOfOrigin('');
    setOldLgaOfOrigin('');
    setNewStateOfOrigin('');
    setNewLgaOfOrigin('');
    setTrackingId('');
    setPassportPhoto('');
    setPhotoName('');
  };

  const handleVerifyNin = async (e: React.FormEvent) => {
    e.preventDefault();
    setVerifyErrorMsg(null);
    setStatusMsg(null);

    const cleanVerifyNin = verifyNinInput.replace(/\D/g, '').trim();
    if (!/^\d{11}$/.test(cleanVerifyNin)) {
      setVerifyErrorMsg('NIN must be exactly 11 numeric digits (0-9).');
      return;
    }

    if (verifyNinCost > 0 && walletBalanceNum < verifyNinCost) {
      setVerifyErrorMsg(
        `Insufficient wallet balance (${formatNairaTwoDecimals(walletBalanceNum)}). NIN Verification requires ${formatNairaTwoDecimals(verifyNinCost)}. Pay via your virtual account or Monnify Gateway to proceed.`
      );
      setVerifyPaySignal((s) => s + 1);
      return;
    }

    setIsVerifyingNin(true);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const token = session?.access_token;

      const resp = await fetch('/api/verify', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          service: 'nin',
          verification_type: 'nin',
          nin: cleanVerifyNin,
          number: cleanVerifyNin,
          slip_type: 'premium',
        }),
      });

      const result = await resp.json().catch(() => ({}));
      if (result?.new_balance !== undefined && result?.new_balance !== null) {
        dispatch(updateWalletBalance(Number(result.new_balance)));
      }

      if (!resp.ok || !result?.success || !result?.data) {
        if (resp.status === 402 || /insufficient/i.test(String(result?.error || ''))) {
          setVerifyPaySignal((s) => s + 1);
        }
        setVerifyErrorMsg(
          result?.error ||
          'Could not verify this NIN. Please confirm the 11-digit NIN is valid before modifying.'
        );
        return;
      }

      const d = result.data || {};
      const fn = cleanNinValue(d.firstname || d.first_name || d.raw?.firstname || d.raw?.first_name);
      const mn = cleanNinValue(d.middlename || d.middle_name || d.raw?.middlename || d.raw?.middle_name);
      const ln = cleanNinValue(d.surname || d.lastname || d.last_name || d.raw?.surname || d.raw?.lastname || d.raw?.last_name);
      const fullName = [fn, mn, ln].filter(Boolean).join(' ').trim();
      const dobRaw = cleanNinValue(d.birthdate || d.date_of_birth || d.dob || d.raw?.birthdate);
      const dobIso = parseNinDobToIso(dobRaw);
      const genderVal = cleanNinValue(d.gender || d.sex || d.raw?.gender);
      const phoneVal = cleanNinValue(d.telephoneno || d.phone || d.phone_number || d.raw?.telephoneno);
      const tidVal = cleanNinValue(d.tracking_id || d.trackingId || d.raw?.trackingId || d.raw?.tracking_id);
      const addrVal = cleanNinValue(d.residence_address || d.address || d.raw?.residence_adress || d.raw?.residence_address);
      const rawResState = cleanNinValue(d.residence_state || d.raw?.residence_state);
      const rawResLga = cleanNinValue(d.residence_lga || d.raw?.residence_lga);
      const photoVal = cleanNinValue(d.photo || d.image);
      const pdfVal = cleanNinValue(d.pdf_url || d.download_url);

      // Prefill current NIN particulars safely into baseline fields (never overwriting requested "New" fields)
      resetFormFields();
      if (ln) setSurname(sanitizeAlphabetName(ln));
      if (fn) setFirstName(sanitizeAlphabetName(fn));
      if (mn) setMiddleName(sanitizeAlphabetName(mn));
      if (dobIso) setOldDob(dobIso);
      if (phoneVal) {
        const cleanPhone = sanitize11DigitPhone(
          phoneVal.startsWith('234') && phoneVal.length === 13 ? `0${phoneVal.slice(3)}` : phoneVal
        );
        if (cleanPhone) setPhoneNumber(cleanPhone);
      }
      if (addrVal) setAddress(addrVal);
      if (tidVal) setTrackingId(tidVal);
      const canonicalResState = matchCanonicalState(rawResState);
      if (canonicalResState) {
        setState(canonicalResState);
        const canonicalResLga = matchCanonicalLga(canonicalResState, rawResLga);
        if (canonicalResLga) setLga(canonicalResLga);
      }

      setVerifiedNin(cleanVerifyNin);
      setVerifiedRecord({
        fullName: fullName || 'Verified NIN Record',
        firstname: fn || undefined,
        middlename: mn || undefined,
        surname: ln || undefined,
        birthdate: dobRaw || undefined,
        gender: genderVal || undefined,
        phone: phoneVal || undefined,
        trackingId: tidVal || undefined,
        address: addrVal || undefined,
        residenceState: rawResState || undefined,
        residenceLga: rawResLga || undefined,
        photo: photoVal || undefined,
        pdfUrl: pdfVal || undefined,
        amountCharged:
          result.amount_charged !== undefined ? Number(result.amount_charged) : verifyNinCost,
      });
      setNin(cleanVerifyNin);
      setStage('modification_form');
      setStatusMsg({
        type: 'success',
        text: `NIN ${cleanVerifyNin} verified (${fullName || 'Record found'}) and debited ${formatNairaTwoDecimals(
          result.amount_charged !== undefined ? Number(result.amount_charged) : verifyNinCost
        )}. The NIN details retrieved from NIMC are displayed below.`,
      });
    } catch (err: any) {
      setVerifyErrorMsg(err?.message || 'Network error while verifying NIN. Please try again.');
    } finally {
      setIsVerifyingNin(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);

    const cleanNin = (verifiedNin || nin).replace(/\D/g, '').trim();
    if (!/^\d{11}$/.test(cleanNin)) {
      setStatusMsg({ type: 'error', text: 'NIN must be exactly 11 numeric digits (0-9).' });
      return;
    }

    if ((!isLocalDirectPreview || verifiedNin) && (!verifiedNin || cleanNin !== verifiedNin)) {
      setStatusMsg({
        type: 'error',
        text: verifiedNin
          ? `Confirmation NIN must match your verified NIN (${verifiedNin}).`
          : 'Please verify the NIN in Step 1 before submitting modification details.',
      });
      return;
    }

    if (isQuickMode) {
      if (modType === 'name' && !isValidAlphabetFullName(newName)) {
        setStatusMsg({ type: 'error', text: 'New Name must contain only alphabets (A-Z).' });
        return;
      }
      if (modType === 'phone' && !isValid11DigitPhone(newPhone)) {
        setStatusMsg({ type: 'error', text: 'New Phone Number must be exactly 11 numeric digits (0-9).' });
        return;
      }
      if (modType === 'address' && !newAddress.trim()) {
        setStatusMsg({ type: 'error', text: 'New Address is required.' });
        return;
      }
      if (!isValidStrictEmail(newEmail)) {
        setStatusMsg({ type: 'error', text: 'Please enter a valid email address with @ (e.g. name@gmail.com or name@yahoo.com).' });
        return;
      }
      if (!emailPassword.trim()) {
        setStatusMsg({ type: 'error', text: 'Email Password is required.' });
        return;
      }
    } else {
      if (modType === 'dob_under_5' || modType === 'dob_above_5') {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(oldDob) || !/^\d{4}-\d{2}-\d{2}$/.test(newDob)) {
          setStatusMsg({ type: 'error', text: 'Please enter or select valid Day/Month/Year (dd/mm/yyyy) dates for both Old DOB and New DOB.' });
          return;
        }
        if (modType === 'dob_above_5') {
          const diffYears =
            Math.abs(new Date(newDob).getTime() - new Date(oldDob).getTime()) /
            (1000 * 60 * 60 * 24 * 365.25);
          if (diffYears <= 5) {
            setStatusMsg({
              type: 'error',
              text: 'For DOB differences of 5 years or less, please select Date of Birth Correction.',
            });
            return;
          }
        }
      }
      if (modType === 'lga_origin' && (!newStateOfOrigin.trim() || !newLgaOfOrigin.trim())) {
        setStatusMsg({
          type: 'error',
          text: 'Please select New State of Origin and New L.G.A of Origin from the dropdowns.',
        });
        return;
      }
      if (!isValidAlphabetSingleName(surname) || !isValidAlphabetSingleName(firstName)) {
        setStatusMsg({
          type: 'error',
          text: 'Personal Surname and First Name are required and must contain only alphabets (A-Z).',
        });
        return;
      }
      if (middleName.trim() && !isValidAlphabetSingleName(middleName)) {
        setStatusMsg({
          type: 'error',
          text: 'Personal Middle Name must contain only alphabets (A-Z).',
        });
        return;
      }
      if (!town.trim() || !state.trim() || !lga.trim() || !address.trim() || !stateOfOrigin.trim() || !lgaOfOrigin.trim()) {
        setStatusMsg({
          type: 'error',
          text: 'Please complete all Personal Data address, State/FCT, and L.G.A dropdown selections.',
        });
        return;
      }
      if (!isValid11DigitPhone(phoneNumber)) {
        setStatusMsg({
          type: 'error',
          text: 'Personal Phone Number must be exactly 11 numeric digits (0-9).',
        });
        return;
      }
      if (!isValidAlphabetSingleName(fatherFirstName) || !isValidAlphabetSingleName(fatherSurname)) {
        setStatusMsg({
          type: 'error',
          text: "Father's First Name and Surname are required and must contain only alphabets (A-Z).",
        });
        return;
      }
      if (!fatherTown.trim() || !fatherState.trim() || !fatherLga.trim()) {
        setStatusMsg({
          type: 'error',
          text: "Please complete Father's Town, State/FCT, and L.G.A selections.",
        });
        return;
      }
      if (!isValidAlphabetSingleName(motherFirstName) || !isValidAlphabetSingleName(motherSurname)) {
        setStatusMsg({
          type: 'error',
          text: "Mother's First Name and Surname are required and must contain only alphabets (A-Z).",
        });
        return;
      }
      if (motherMiddleName.trim() && !isValidAlphabetSingleName(motherMiddleName)) {
        setStatusMsg({
          type: 'error',
          text: "Mother's Middle Name must contain only alphabets (A-Z).",
        });
        return;
      }
      if (!motherTown.trim() || !motherState.trim()) {
        setStatusMsg({
          type: 'error',
          text: "Please enter Mother's Town and select Mother's State/FCT.",
        });
        return;
      }
    }

    if (activeCost > 0 && walletBalanceNum < activeCost) {
      setStatusMsg({
        type: 'error',
        text: `Insufficient wallet balance (${formatNairaTwoDecimals(walletBalanceNum)}). ${activeSession.label} requires ${formatNairaTwoDecimals(activeCost)}. Transfer to your virtual account or complete payment via Monnify to submit.`,
      });
      setSubmitPaySignal((s) => s + 1);
      return;
    }

    setIsSubmitting(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token;

      const bodyPayload = isQuickMode
        ? {
          nin: cleanNin,
          modificationType: modType,
          correction: {
            newName: modType === 'name' ? newName : undefined,
            newPhone: modType === 'phone' ? newPhone : undefined,
            newAddress: modType === 'address' ? newAddress : undefined,
            newEmail,
            emailPassword,
          },
        }
        : {
          nin: cleanNin,
          modificationType: modType,
          correction: {
            oldDob,
            newDob,
            oldStateOfOrigin,
            oldLgaOfOrigin,
            newStateOfOrigin,
            newLgaOfOrigin,
          },
          personal: {
            surname,
            firstName,
            middleName,
            town,
            state,
            lga,
            address,
            stateOfOrigin,
            lgaOfOrigin,
            phoneNumber,
          },
          father: {
            firstName: fatherFirstName,
            surname: fatherSurname,
            town: fatherTown,
            state: fatherState,
            lga: fatherLga,
          },
          mother: {
            firstName: motherFirstName,
            surname: motherSurname,
            middleName: motherMiddleName,
            town: motherTown,
            state: motherState,
          },
          trackingId,
          passportPhoto,
        };

      const resp = await fetch('/api/corrections', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(bodyPayload),
      });

      const result = await resp.json();
      if (result.success) {
        if (result.new_balance !== undefined) {
          dispatch(updateWalletBalance(result.new_balance));
        }
        setStatusMsg({
          type: 'success',
          text: `${activeSession.label} request received! Sent to Admin Dashboard for processing.`,
          ref: result.reference,
        });
        resetFormFields();
        loadHistory();
      } else {
        if (resp.status === 402 || /insufficient/i.test(String(result?.error || ''))) {
          setSubmitPaySignal((s) => s + 1);
        }
        setStatusMsg({
          type: 'error',
          text: result.error || 'Failed to submit Data Correction request.',
        });
      }
    } catch (err: any) {
      setStatusMsg({
        type: 'error',
        text: err?.message || 'Network error submitting Data Correction.',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const labelCls = 'block text-[11px] font-semibold text-gray-700 mb-1';
  const inputCls = 'h-9 text-xs bg-white border-gray-200 focus:border-[#008751]';

  return (
    <ContentWidthContainer variant="wide" className="py-5 space-y-5">
      {/* Header with Live Wallet Balance */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-[#008751] transition-colors mb-1.5"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Dashboard
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-black tracking-tight text-foreground flex items-center gap-2">
              <FileEdit className="h-5 w-5 text-[#008751]" />
              NIN Modification
            </h1>
            <span className="inline-flex items-center rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[10px] font-bold text-[#008751]">
              myninverify.com Services
            </span>
          </div>
          <p className="text-xs text-muted-foreground mt-0.5">
            Verify the NIN first (which locks into the form), choose what you want to change, and submit your modification details.
          </p>
        </div>

        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 px-4 py-2.5 shrink-0 flex flex-col justify-center">
          <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-800/80">
            Wallet Balance
          </span>
          <span className="text-base sm:text-lg font-black text-[#008751] font-mono">
            {formatNairaTwoDecimals(walletBalanceNum)}
          </span>
        </div>
      </div>

      {/* Step Progress Bar (shown in production or when previewing gate) */}
      {(!isLocalDirectPreview || stage !== 'modification_form' || !!verifiedNin) && (
        <div className="grid grid-cols-3 gap-2 rounded-2xl border border-black/10 bg-white p-2 shadow-2xs text-[11px] font-bold">
          <div className="flex items-center justify-center gap-1.5 rounded-xl bg-emerald-50 text-[#008751] px-2.5 py-2">
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">1. Agreement {stage !== 'agreement' ? '✓' : ''}</span>
          </div>
          <div
            className={`flex items-center justify-center gap-1.5 rounded-xl px-2.5 py-2 ${stage === 'verify_nin'
              ? 'bg-[#008751] text-white shadow-2xs'
              : stage === 'modification_form'
                ? 'bg-emerald-50 text-[#008751]'
                : 'bg-gray-50 text-gray-500'
              }`}
          >
            <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">Step 1 · Verify NIN</span>
          </div>
          <div
            className={`flex items-center justify-center gap-1.5 rounded-xl px-2.5 py-2 ${stage === 'modification_form'
              ? 'bg-[#008751] text-white shadow-2xs'
              : 'bg-gray-50 text-gray-500'
              }`}
          >
            <FileEdit className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">Step 2 · Modify Details</span>
          </div>
        </div>
      )}

      {/* Step 1: Mandatory NIN Verification Before Modification */}
      {stage === 'verify_nin' && (
        <div className="space-y-4">
          {/* Required Valid NIN Notice */}
          <div className="rounded-2xl border border-amber-300 bg-amber-50/80 px-4 py-3.5 flex items-start gap-3 shadow-2xs">
            <AlertCircle className="h-5 w-5 text-amber-700 shrink-0 mt-0.5" />
            <div className="space-y-1 text-xs">
              <div className="font-extrabold text-amber-950">
                Important Notice: NIN Validation Required First
              </div>
              <p className="text-amber-900 leading-relaxed">
                We have to ensure that the submitted NIN is valid before any modification request can be accepted. Please verify the 11-digit NIN below first — once verified and debited, the modification page will open to receive your information.
              </p>
            </div>
          </div>

          <form
            onSubmit={handleVerifyNin}
            className="rounded-2xl border border-black/10 bg-white p-5 sm:p-6 shadow-xs space-y-5"
          >
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-gray-100 pb-4">
              <div>
                <span className="inline-flex items-center rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#008751] mb-1.5">
                  Step 1 · Verify NIN
                </span>
                <h2 className="text-base sm:text-lg font-extrabold text-gray-900">
                  Enter the NIN you want to modify
                </h2>
                <p className="text-xs text-gray-500 mt-0.5">
                  Confirm the citizen record exists on NIMC before opening the modification form.
                </p>
              </div>

              <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 px-4 py-2.5 text-left sm:text-right shrink-0">
                <div className="text-[11px] font-bold text-gray-700">Verification Charge</div>
                <div className="text-[10px] text-gray-500">Charged only when a record is found</div>
                <div className="text-base font-black text-[#008751] font-mono mt-0.5">
                  {formatNairaTwoDecimals(verifyNinCost)}
                </div>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <label className="text-xs font-bold text-gray-800">
                  NIN Number <span className="text-red-500">*</span>
                </label>
                <span
                  className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold ${verifyNinInput.length === 11
                    ? 'bg-[#dcfce7] text-[#15803d]'
                    : 'bg-gray-100 text-gray-500'
                    }`}
                >
                  {verifyNinInput.length} / 11 digits
                </span>
              </div>
              <Input
                type="text"
                inputMode="numeric"
                maxLength={11}
                value={verifyNinInput}
                onChange={(e) => {
                  setVerifyNinInput(e.target.value.replace(/\D/g, '').slice(0, 11));
                  setVerifyErrorMsg(null);
                }}
                placeholder="Enter 11-digit NIN"
                className="h-11 font-mono text-sm tracking-wider bg-white border-gray-300 focus:border-[#008751]"
                required
              />
              <p className="text-[11px] text-gray-500 mt-1">
                Enter exactly 11 digits. Wallet is refunded automatically if no valid record is found.
              </p>
            </div>

            <ServicePaymentConnector
              serviceLabel="NIN Verification"
              requiredAmount={verifyNinCost}
              redirectPath="/correction"
              launchGatewaySignal={verifyPaySignal}
              onPaymentConfirmed={() => setVerifyErrorMsg(null)}
              compact
            />

            {verifyErrorMsg && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700 flex items-start gap-2.5">
                <AlertCircle className="h-4 w-4 text-red-600 shrink-0 mt-0.5" />
                <span className="font-semibold">{verifyErrorMsg}</span>
              </div>
            )}

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
              <button
                type="button"
                onClick={() => setStage('agreement')}
                className="inline-flex items-center justify-center rounded-xl border border-gray-200 bg-white hover:bg-gray-50 px-4 py-2.5 text-xs font-bold text-gray-700 cursor-pointer"
              >
                View Service Agreement
              </button>
              <button
                type="submit"
                disabled={isVerifyingNin || verifyNinInput.length !== 11}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#008751] hover:bg-[#007043] text-white px-6 py-3 text-xs sm:text-sm font-bold shadow-xs transition-all disabled:opacity-60 cursor-pointer"
              >
                {isVerifyingNin ? (
                  <>
                    <RefreshCw className="h-4 w-4 animate-spin" />
                    Verifying NIN...
                  </>
                ) : (
                  <>
                    Verify NIN ({formatNairaTwoDecimals(verifyNinCost)})
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Step 2: Modification Form (Direct in local dev; unlocked after NIN verified & wallet debited in production) */}
      {stage === 'modification_form' && (verifiedNin || isLocalDirectPreview) && (
        <>
          {verifiedNin ? (
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 sm:p-5 space-y-3.5 shadow-2xs">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-emerald-200/70 pb-3">
                <div className="flex items-start gap-2.5">
                  <CheckCircle2 className="h-5 w-5 text-[#008751] shrink-0 mt-0.5" />
                  <div className="text-xs">
                    <div className="font-extrabold text-gray-900">
                      Step 2 · Verified NIN Record:{' '}
                      <span className="font-mono text-[#008751]">{verifiedNin}</span>
                      {verifiedRecord?.fullName ? ` — ${verifiedRecord.fullName}` : ''}
                    </div>
                    <p className="text-gray-600 mt-0.5">
                      Verification charge debited ({formatNairaTwoDecimals(verifiedRecord?.amountCharged ?? verifyNinCost)}). NIN details below were retrieved from NIMC and your verified NIN is locked in the form.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setStage('verify_nin');
                    setVerifiedNin('');
                    setVerifiedRecord(null);
                    setNin('');
                    resetFormFields();
                    setStatusMsg(null);
                  }}
                  className="rounded-lg border border-emerald-300 bg-white hover:bg-emerald-50 px-3 py-1.5 text-[11px] font-bold text-[#008751] shrink-0 cursor-pointer"
                >
                  Verify Another NIN
                </button>
              </div>

              {verifiedRecord && (
                <div className="flex flex-col sm:flex-row items-start gap-4 rounded-xl border border-emerald-200/80 bg-white p-3.5">
                  {verifiedRecord.photo ? (
                    <img
                      src={verifiedRecord.photo}
                      alt="Verified citizen photograph"
                      className="h-24 w-20 rounded-lg object-cover border border-gray-200 shrink-0 bg-gray-50"
                    />
                  ) : (
                    <div className="flex h-24 w-20 shrink-0 items-center justify-center rounded-lg border border-gray-200 bg-gray-50 text-gray-400">
                      <User className="h-8 w-8" />
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-4 gap-y-2 flex-1 text-xs w-full">
                    <div>
                      <div className="text-[10px] font-bold uppercase tracking-wider text-gray-400">Surname</div>
                      <div className="font-bold text-gray-900">{verifiedRecord.surname || '—'}</div>
                    </div>
                    <div>
                      <div className="text-[10px] font-bold uppercase tracking-wider text-gray-400">First Name</div>
                      <div className="font-bold text-gray-900">{verifiedRecord.firstname || '—'}</div>
                    </div>
                    <div>
                      <div className="text-[10px] font-bold uppercase tracking-wider text-gray-400">Middle Name</div>
                      <div className="font-bold text-gray-900">{verifiedRecord.middlename || '—'}</div>
                    </div>
                    <div>
                      <div className="text-[10px] font-bold uppercase tracking-wider text-gray-400">Date of Birth</div>
                      <div className="font-semibold text-gray-900 font-mono">
                        {parseNinDobToIso(verifiedRecord.birthdate)
                          ? formatDobDmy(parseNinDobToIso(verifiedRecord.birthdate))
                          : verifiedRecord.birthdate || '—'}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] font-bold uppercase tracking-wider text-gray-400">Gender</div>
                      <div className="font-semibold text-gray-900 uppercase">{verifiedRecord.gender || '—'}</div>
                    </div>
                    <div>
                      <div className="text-[10px] font-bold uppercase tracking-wider text-gray-400">Phone Number</div>
                      <div className="font-semibold text-gray-900 font-mono">{verifiedRecord.phone || '—'}</div>
                    </div>
                    <div>
                      <div className="text-[10px] font-bold uppercase tracking-wider text-gray-400">Tracking ID</div>
                      <div className="font-semibold text-gray-900 font-mono">{verifiedRecord.trackingId || '—'}</div>
                    </div>
                    <div className="sm:col-span-2">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-gray-400">Residence Address</div>
                      <div className="font-medium text-gray-800">
                        {[verifiedRecord.address, verifiedRecord.residenceLga, verifiedRecord.residenceState]
                          .filter(Boolean)
                          .join(', ') || '—'}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          ) : isLocalDirectPreview ? (
            <div className="rounded-2xl border border-sky-200 bg-sky-50/80 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="text-xs text-sky-900">
                <span className="font-extrabold">Local Data View Mode:</span> Agreement &amp; NIN Verification are bypassed locally so you can review all data pages directly. Live deployment will show the Agreement &amp; NIN Verification gate automatically.
              </div>
              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                <a
                  href="http://localhost:3001/?tab=corrections"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-lg bg-[#008751] hover:bg-[#007043] text-white px-2.5 py-1.5 text-[11px] font-bold"
                >
                  Open SuperAdmin Inbox →
                </a>
                <button
                  type="button"
                  onClick={() => setStage('agreement')}
                  className="rounded-lg border border-sky-300 bg-white hover:bg-sky-50 px-2.5 py-1.5 text-[11px] font-bold text-sky-800 cursor-pointer"
                >
                  Preview Agreement
                </button>
                <button
                  type="button"
                  onClick={() => setStage('verify_nin')}
                  className="rounded-lg border border-sky-300 bg-white hover:bg-sky-50 px-2.5 py-1.5 text-[11px] font-bold text-sky-800 cursor-pointer"
                >
                  Preview Verify Step
                </button>
              </div>
            </div>
          ) : null}

          <form onSubmit={handleSubmit} className="space-y-5">
            {/* Card 1: Select Modification Type (always first on top) */}
            <div className="rounded-2xl border border-black/10 bg-white p-4 sm:p-6 shadow-xs">
              <label className="block text-xs font-bold text-gray-800 mb-2.5">
                Select Modification Type <span className="text-red-500">*</span>
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                {CORRECTION_SESSIONS.map((s) => {
                  const isSelected = modType === s.id;
                  const sPrice = getCorrectionPriceForRole(s, currentUser?.role, currentUser?.email);
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => {
                        setModType(s.id);
                        setStatusMsg(null);
                      }}
                      className={`rounded-xl border px-3 py-2.5 text-center transition-all cursor-pointer flex flex-col items-center justify-center min-h-[58px] ${isSelected
                        ? 'bg-[#008751] border-[#008751] text-white shadow-sm'
                        : 'bg-white border-gray-200 text-gray-800 hover:border-[#008751]/60 hover:bg-emerald-50/30'
                        }`}
                    >
                      <span className="text-[11px] font-bold leading-tight">{s.label}</span>
                      {sPrice > 0 ? (
                        <span
                          className={`text-[11px] font-extrabold mt-0.5 ${isSelected ? 'text-white/95' : 'text-[#008751]'
                            }`}
                        >
                          {formatMoney(sPrice)}
                        </span>
                      ) : null}
                      <span
                        className={`text-[10px] font-medium mt-0.5 ${isSelected ? 'text-emerald-100' : 'text-gray-400'
                          }`}
                      >
                        {s.processingBadge}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Card 2: Modification Form matching template */}
            <div className="rounded-2xl border-2 border-amber-300/80 bg-[#fffdf7] p-4 sm:p-6 shadow-xs space-y-5">
              {/* Form Header */}
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-3 border-b border-amber-200/70">
                <div className="flex items-start gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700 border border-amber-200">
                    <FileEdit className="h-4 w-4" />
                  </div>
                  <div>
                    <h2 className="text-sm sm:text-base font-extrabold text-gray-900">
                      {activeSession.formTitle}
                    </h2>
                    <p className="text-[11px] text-gray-500">{activeSession.formSubtitle}</p>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 self-start sm:self-center rounded-full bg-amber-100 border border-amber-200 px-2.5 py-1 text-[11px] font-bold text-amber-900 shrink-0">
                  <Clock className="h-3 w-3" />
                  {activeSession.processingBadge}
                </span>
              </div>

              {/* Small Processing Duration Note */}
              <div className="rounded-xl border border-amber-200 bg-amber-50/85 px-3.5 py-2 flex items-center gap-2 text-[11px] font-semibold text-amber-950">
                <Clock className="h-3.5 w-3.5 text-amber-700 shrink-0" />
                <span>{activeSession.processingTimeNote}</span>
              </div>

              {/* 11 Digit NIN Number — first input below Select Modification Type across all forms; locked once verified */}
              <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-2xs">
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <label className="text-xs font-bold text-gray-800 flex items-center gap-1.5">
                    {verifiedNin && <Lock className="h-3.5 w-3.5 text-[#008751]" />}
                    <span>
                      {verifiedNin ? 'Verified 11 Digit NIN Number (Locked)' : '11 Digit NIN Number'}
                    </span>{' '}
                    <span className="text-red-500">*</span>
                  </label>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${verifiedNin
                      ? 'bg-[#dcfce7] text-[#15803d] border border-emerald-300'
                      : nin.length === 11
                        ? 'bg-[#dcfce7] text-[#15803d]'
                        : 'bg-gray-100 text-gray-500'
                      }`}
                  >
                    {verifiedNin ? (
                      <>
                        <Lock className="h-3 w-3" /> Locked · 11 / 11
                      </>
                    ) : (
                      `${nin.length} / 11 digits`
                    )}
                  </span>
                </div>
                <Input
                  type="text"
                  inputMode="numeric"
                  maxLength={11}
                  value={verifiedNin || nin}
                  readOnly={Boolean(verifiedNin)}
                  disabled={Boolean(verifiedNin)}
                  onChange={(e) => {
                    if (verifiedNin) return;
                    setNin(e.target.value.replace(/\D/g, '').slice(0, 11));
                  }}
                  placeholder="e.g. 10293847561"
                  className={`h-11 font-mono text-sm tracking-wider ${verifiedNin
                    ? 'bg-emerald-50/75 border-emerald-300 text-emerald-950 font-bold cursor-not-allowed'
                    : 'bg-white border-gray-300 focus:border-[#008751]'
                    }`}
                  required
                />
                <p className="text-[11px] text-gray-500 mt-1">
                  {verifiedNin
                    ? `Verified NIN (${verifiedNin}) is locked and cannot be edited here. Click "Verify Another NIN" above to change.`
                    : 'Must be exactly 11 numeric digits (0-9)'}
                </p>
              </div>

              {/* Highlighted Target Correction Box */}
              <div className="rounded-xl border border-amber-300 bg-white p-4 space-y-3.5 shadow-2xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-100 text-amber-700">
                      <Calendar className="h-4 w-4" />
                    </div>
                    <div>
                      <h3 className="text-xs font-black tracking-wide text-gray-900 uppercase">
                        {activeSession.sectionTitle}
                      </h3>
                      <p className="text-[11px] text-gray-500">{activeSession.sectionSubtitle}</p>
                    </div>
                  </div>
                  <span className="inline-flex items-center rounded-full bg-amber-100 border border-amber-200 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-800">
                    Verification Required
                  </span>
                </div>

                {(modType === 'dob_under_5' || modType === 'dob_above_5') && (
                  <div className="space-y-3 pt-1">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-1.5">
                          <label className="text-xs font-bold text-gray-800">
                            Old DOB (Day / Month / Year) <span className="text-red-500">*</span>
                          </label>
                          <span className="rounded-full bg-rose-100 text-rose-700 px-2 py-0.5 text-[10px] font-semibold">
                            DD / MM / YYYY
                          </span>
                        </div>
                        <DobDayMonthYearInput
                          value={oldDob}
                          onChange={setOldDob}
                          required
                        />
                        <p className="text-[10px] text-gray-400 mt-1">
                          Select Day first, then Month, then Year on your NIN profile
                        </p>
                      </div>

                      <div>
                        <div className="flex items-center justify-between gap-2 mb-1.5">
                          <label className="text-xs font-bold text-gray-800">
                            New DOB (Day / Month / Year) <span className="text-red-500">*</span>
                          </label>
                          <span className="rounded-full bg-emerald-100 text-emerald-700 px-2 py-0.5 text-[10px] font-semibold">
                            DD / MM / YYYY
                          </span>
                        </div>
                        <DobDayMonthYearInput
                          value={newDob}
                          onChange={setNewDob}
                          required
                        />
                        <p className="text-[10px] text-gray-400 mt-1">
                          {modType === 'dob_above_5'
                            ? 'Target date (Day/Month/Year, > 5 years difference from Old DOB)'
                            : 'Target correct date of birth (Day / Month / Year)'}
                        </p>
                      </div>
                    </div>

                    <div className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 flex items-start gap-2 text-xs text-amber-950">
                      <AlertCircle className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
                      <span>
                        <strong>Passport Photo Note:</strong> A clear passport photograph with <strong>the two shoulders clearly showing</strong> must be submitted for Date of Birth correction.
                      </span>
                    </div>
                  </div>
                )}

                {isQuickMode && (
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-1">
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <label className={labelCls}>
                          {modType === 'name'
                            ? 'New Name'
                            : modType === 'phone'
                              ? 'New Phone Number'
                              : 'New Address'}{' '}
                          <span className="text-red-500">*</span>
                        </label>
                        {modType === 'phone' && (
                          <span
                            className={`text-[10px] font-bold ${newPhone.length === 11 ? 'text-[#008751]' : 'text-gray-400'
                              }`}
                          >
                            {newPhone.length}/11 digits
                          </span>
                        )}
                      </div>
                      {modType === 'name' ? (
                        <>
                          <Input
                            placeholder="Alphabets only (e.g. JOHN OKON)"
                            value={newName}
                            onChange={(e) => setNewName(sanitizeAlphabetFullName(e.target.value))}
                            className={inputCls}
                            required
                          />
                          <p className="text-[10px] text-gray-400 mt-1">Alphabets only (A–Z)</p>
                        </>
                      ) : modType === 'phone' ? (
                        <>
                          <Input
                            type="tel"
                            inputMode="numeric"
                            maxLength={11}
                            placeholder="11 digits (e.g. 08098765432)"
                            value={newPhone}
                            onChange={(e) => setNewPhone(sanitize11DigitPhone(e.target.value))}
                            className={`${inputCls} font-mono`}
                            required
                          />
                          <p className="text-[10px] text-gray-400 mt-1">Must be exactly 11 numeric digits</p>
                        </>
                      ) : (
                        <Input
                          placeholder="Enter full new residential address"
                          value={newAddress}
                          onChange={(e) => setNewAddress(e.target.value)}
                          className={inputCls}
                          required
                        />
                      )}
                    </div>

                    <div>
                      <label className={labelCls}>
                        New Email <span className="text-red-500">*</span>
                      </label>
                      <Input
                        type="email"
                        placeholder="e.g. newaccount@gmail.com"
                        value={newEmail}
                        onChange={(e) => setNewEmail(e.target.value.replace(/\s+/g, ''))}
                        className={inputCls}
                        required
                      />
                      <p className="text-[10px] text-gray-400 mt-1">Valid format with @ (e.g. @gmail.com, @yahoo.com)</p>
                    </div>

                    <div>
                      <label className={labelCls}>
                        Email Password <span className="text-red-500">*</span>
                      </label>
                      <div className="relative">
                        <Input
                          type={showEmailPass ? 'text' : 'password'}
                          placeholder="Enter password for the new email"
                          value={emailPassword}
                          onChange={(e) => setEmailPassword(e.target.value)}
                          className={`${inputCls} pr-9`}
                          required
                        />
                        <button
                          type="button"
                          onClick={() => setShowEmailPass((v) => !v)}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 cursor-pointer"
                          aria-label="Toggle password visibility"
                        >
                          {showEmailPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {modType === 'lga_origin' && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
                    <div className="space-y-2">
                      <span className="inline-block rounded-full bg-rose-100 text-rose-700 px-2 py-0.5 text-[10px] font-bold">
                        Current Origin on File
                      </span>
                      <div className="grid grid-cols-2 gap-2">
                        <StateSelect
                          value={oldStateOfOrigin}
                          onChange={(st) => {
                            setOldStateOfOrigin(st);
                            if (!getLgasForState(st).includes(oldLgaOfOrigin)) setOldLgaOfOrigin('');
                          }}
                          placeholder="Current State / FCT"
                        />
                        <LgaSelect
                          selectedState={oldStateOfOrigin}
                          value={oldLgaOfOrigin}
                          onChange={setOldLgaOfOrigin}
                          placeholder="Current L.G.A"
                        />
                      </div>
                    </div>
                    <div className="space-y-2">
                      <span className="inline-block rounded-full bg-emerald-100 text-emerald-700 px-2 py-0.5 text-[10px] font-bold">
                        Target New State &amp; LGA of Origin *
                      </span>
                      <div className="grid grid-cols-2 gap-2">
                        <StateSelect
                          value={newStateOfOrigin}
                          onChange={(st) => {
                            setNewStateOfOrigin(st);
                            if (!getLgasForState(st).includes(newLgaOfOrigin)) setNewLgaOfOrigin('');
                          }}
                          placeholder="New State / FCT *"
                          required
                        />
                        <LgaSelect
                          selectedState={newStateOfOrigin}
                          value={newLgaOfOrigin}
                          onChange={setNewLgaOfOrigin}
                          placeholder="New L.G.A *"
                          required
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {!isQuickMode && (
                <>
                  {/* Section: PERSONAL DATA */}
                  <div className="space-y-3 pt-1">
                    <div className="flex items-center gap-2">
                      <span className="inline-flex items-center rounded bg-emerald-100 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-emerald-800">
                        Personal Data
                      </span>
                      <span className="text-[11px] text-gray-500">Applicant legal profile particulars</span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className={labelCls}>Surname <span className="text-red-500">*</span></label>
                        <Input placeholder="Alphabets only" value={surname} onChange={(e) => setSurname(sanitizeAlphabetName(e.target.value))} className={inputCls} required />
                      </div>
                      <div>
                        <label className={labelCls}>First Name <span className="text-red-500">*</span></label>
                        <Input placeholder="Alphabets only" value={firstName} onChange={(e) => setFirstName(sanitizeAlphabetName(e.target.value))} className={inputCls} required />
                      </div>
                      <div>
                        <label className={labelCls}>Middle Name</label>
                        <Input placeholder="Alphabets only (optional)" value={middleName} onChange={(e) => setMiddleName(sanitizeAlphabetName(e.target.value))} className={inputCls} />
                      </div>

                      <div>
                        <label className={labelCls}>Town <span className="text-red-500">*</span></label>
                        <Input placeholder="Town" value={town} onChange={(e) => setTown(e.target.value)} className={inputCls} required />
                      </div>
                      <div>
                        <label className={labelCls}>State <span className="text-red-500">*</span></label>
                        <StateSelect
                          value={state}
                          onChange={(st) => {
                            setState(st);
                            if (!getLgasForState(st).includes(lga)) setLga('');
                          }}
                          placeholder="Select State / FCT"
                          required
                        />
                      </div>
                      <div>
                        <label className={labelCls}>L.G.A <span className="text-red-500">*</span></label>
                        <LgaSelect
                          selectedState={state}
                          value={lga}
                          onChange={setLga}
                          placeholder="Select L.G.A"
                          required
                        />
                      </div>

                      <div>
                        <label className={labelCls}>Address <span className="text-red-500">*</span></label>
                        <Input placeholder="Address" value={address} onChange={(e) => setAddress(e.target.value)} className={inputCls} required />
                      </div>
                      <div>
                        <label className={labelCls}>State of Origin <span className="text-red-500">*</span></label>
                        <StateSelect
                          value={stateOfOrigin}
                          onChange={(st) => {
                            setStateOfOrigin(st);
                            if (!getLgasForState(st).includes(lgaOfOrigin)) setLgaOfOrigin('');
                          }}
                          placeholder="Select State of Origin"
                          required
                        />
                      </div>
                      <div>
                        <label className={labelCls}>L.G.A of Origin <span className="text-red-500">*</span></label>
                        <LgaSelect
                          selectedState={stateOfOrigin}
                          value={lgaOfOrigin}
                          onChange={setLgaOfOrigin}
                          placeholder="Select L.G.A of Origin"
                          required
                        />
                      </div>

                      <div>
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <label className={labelCls}>Phone Number <span className="text-red-500">*</span></label>
                          <span className={`text-[10px] font-bold ${phoneNumber.length === 11 ? 'text-[#008751]' : 'text-gray-400'}`}>
                            {phoneNumber.length}/11 digits
                          </span>
                        </div>
                        <Input
                          type="tel"
                          inputMode="numeric"
                          maxLength={11}
                          placeholder="11 digits (e.g. 08031234567)"
                          value={phoneNumber}
                          onChange={(e) => setPhoneNumber(sanitize11DigitPhone(e.target.value))}
                          className={`${inputCls} font-mono`}
                          required
                        />
                      </div>
                    </div>
                  </div>

                  {/* Section: FATHER'S INFORMATION */}
                  <div className="space-y-3 pt-1">
                    <div className="flex items-center gap-2">
                      <span className="inline-flex items-center gap-1 rounded bg-sky-100 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-sky-800">
                        <User className="h-3 w-3" />
                        Father&apos;s Information
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className={labelCls}>First Name <span className="text-red-500">*</span></label>
                        <Input placeholder="Alphabets only" value={fatherFirstName} onChange={(e) => setFatherFirstName(sanitizeAlphabetName(e.target.value))} className={inputCls} required />
                      </div>
                      <div>
                        <label className={labelCls}>Surname <span className="text-red-500">*</span></label>
                        <Input placeholder="Alphabets only" value={fatherSurname} onChange={(e) => setFatherSurname(sanitizeAlphabetName(e.target.value))} className={inputCls} required />
                      </div>
                      <div>
                        <label className={labelCls}>Town <span className="text-red-500">*</span></label>
                        <Input placeholder="Town" value={fatherTown} onChange={(e) => setFatherTown(e.target.value)} className={inputCls} required />
                      </div>
                      <div>
                        <label className={labelCls}>State <span className="text-red-500">*</span></label>
                        <StateSelect
                          value={fatherState}
                          onChange={(st) => {
                            setFatherState(st);
                            if (!getLgasForState(st).includes(fatherLga)) setFatherLga('');
                          }}
                          placeholder="Select State / FCT"
                          required
                        />
                      </div>
                      <div>
                        <label className={labelCls}>L.G.A <span className="text-red-500">*</span></label>
                        <LgaSelect
                          selectedState={fatherState}
                          value={fatherLga}
                          onChange={setFatherLga}
                          placeholder="Select L.G.A"
                          required
                        />
                      </div>
                    </div>
                  </div>

                  {/* Section: MOTHER'S INFORMATION */}
                  <div className="space-y-3 pt-1">
                    <div className="flex items-center gap-2">
                      <span className="inline-flex items-center gap-1 rounded bg-purple-100 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-purple-800">
                        <Users className="h-3 w-3" />
                        Mother&apos;s Information
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className={labelCls}>First Name <span className="text-red-500">*</span></label>
                        <Input placeholder="Alphabets only" value={motherFirstName} onChange={(e) => setMotherFirstName(sanitizeAlphabetName(e.target.value))} className={inputCls} required />
                      </div>
                      <div>
                        <label className={labelCls}>Surname <span className="text-red-500">*</span></label>
                        <Input placeholder="Alphabets only" value={motherSurname} onChange={(e) => setMotherSurname(sanitizeAlphabetName(e.target.value))} className={inputCls} required />
                      </div>
                      <div>
                        <label className={labelCls}>Middle Name</label>
                        <Input placeholder="Alphabets only (optional)" value={motherMiddleName} onChange={(e) => setMotherMiddleName(sanitizeAlphabetName(e.target.value))} className={inputCls} />
                      </div>
                      <div>
                        <label className={labelCls}>Town <span className="text-red-500">*</span></label>
                        <Input placeholder="Town" value={motherTown} onChange={(e) => setMotherTown(e.target.value)} className={inputCls} required />
                      </div>
                      <div>
                        <label className={labelCls}>State <span className="text-red-500">*</span></label>
                        <StateSelect
                          value={motherState}
                          onChange={setMotherState}
                          placeholder="Select State / FCT"
                          required
                        />
                      </div>
                    </div>
                  </div>

                  {/* Section: TRACKING ID */}
                  <div className="space-y-2 pt-1">
                    <span className="inline-flex items-center rounded bg-slate-100 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-slate-700">
                      Tracking ID
                    </span>
                    <Input
                      placeholder="Enter tracking ID if available"
                      value={trackingId}
                      onChange={(e) => setTrackingId(e.target.value.trim().toUpperCase())}
                      className={`${inputCls} font-mono`}
                    />
                  </div>

                  {/* Section: PASSPORT PHOTOGRAPH */}
                  <div className="space-y-2 pt-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center rounded bg-teal-100 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-teal-800">
                        Passport Photograph
                      </span>
                      <span className="text-[11px] font-semibold text-amber-800">
                        Note: Submit a clear passport with the two shoulders showing
                      </span>
                    </div>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/jpg,image/webp"
                      onChange={handlePhotoUpload}
                      className="hidden"
                    />
                    {passportPhoto ? (
                      <div className="flex items-center gap-4 rounded-xl border border-emerald-200 bg-white p-3">
                        <img
                          src={passportPhoto}
                          alt="Uploaded passport"
                          className="h-16 w-16 rounded-lg object-cover border border-gray-200"
                        />
                        <div className="flex-1 min-w-0">
                          <div className="text-xs font-bold text-gray-800 truncate">{photoName || 'passport.jpg'}</div>
                          <div className="text-[11px] text-emerald-700 font-medium">Ready for submission</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setPassportPhoto('');
                            setPhotoName('');
                            if (fileInputRef.current) fileInputRef.current.value = '';
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-[11px] font-bold text-red-600 hover:bg-red-100 cursor-pointer"
                        >
                          <X className="h-3.5 w-3.5" /> Remove
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="w-full rounded-xl border-2 border-dashed border-gray-300 bg-white hover:border-[#008751] hover:bg-emerald-50/20 transition-colors p-6 flex flex-col items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Upload className="h-5 w-5 text-gray-400" />
                        <span className="text-xs font-semibold text-gray-700">
                          Click to upload passport photo
                        </span>
                        <span className="text-[10px] text-gray-400">JPG, PNG | Max 2 MB</span>
                      </button>
                    )}
                  </div>
                </>
              )}
            </div>

            {/* Payment Gateway & Dedicated Virtual Account Connector */}
            <ServicePaymentConnector
              serviceLabel={activeSession.label}
              requiredAmount={activeCost}
              redirectPath="/correction"
              launchGatewaySignal={submitPaySignal}
              onPaymentConfirmed={() => setStatusMsg(null)}
            />

            {/* Status alert */}
            {statusMsg && (
              <div
                className={`flex items-start gap-2.5 rounded-xl border p-3.5 text-xs ${statusMsg.type === 'success'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : 'border-red-200 bg-red-50 text-red-700'
                  }`}
              >
                {statusMsg.type === 'success' ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-[#008751]" />
                ) : (
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-red-600" />
                )}
                <div className="flex-1">
                  <div className="font-semibold">{statusMsg.text}</div>
                  {statusMsg.ref && (
                    <div className="mt-1 font-mono text-[11px] opacity-85">
                      Reference: {statusMsg.ref}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Bottom Submit Footer Bar */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-2xl border border-black/10 bg-white px-4 py-3.5 shadow-2xs">
              <div className="flex items-center gap-2 text-[11px] text-gray-500">
                <ShieldCheck className="h-4 w-4 text-[#008751] shrink-0" />
                <span>
                  Secure Form Submission • Tracking reference issued immediately
                </span>
              </div>
              <button
                type="submit"
                disabled={isSubmitting}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#008751] hover:bg-[#007043] text-white px-6 py-3 text-xs sm:text-sm font-bold shadow-xs transition-all disabled:opacity-60 cursor-pointer"
              >
                {isSubmitting ? (
                  <>
                    <RefreshCw className="h-4 w-4 animate-spin" />
                    Submitting...
                  </>
                ) : (
                  <>
                    Submit
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>
            </div>
          </form>
        </>
      )}

      {/* Submitted History Table Panel */}
      <div className="rounded-2xl border border-black/10 bg-white shadow-xs overflow-hidden">
        <div className="flex items-center justify-between gap-3 px-4 py-3.5 border-b border-black/10">
          <div>
            <h3 className="text-sm font-bold text-gray-900">
              My Data Correction Requests
            </h3>
            <p className="text-[11px] text-gray-500">
              Live status table from the Admin processing desk — shows Cleared once marked complete
            </p>
          </div>
          <button
            type="button"
            onClick={async () => {
              setIsRefreshing(true);
              await loadHistory();
              setIsRefreshing(false);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 px-3 py-1.5 text-xs font-semibold text-gray-700 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>

        <div className="overflow-x-auto">
          {historyRows.length === 0 ? (
            <div className="py-10 text-center text-xs text-gray-400 italic">
              No data correction requests submitted yet.
            </div>
          ) : (
            <table className="w-full text-left text-xs border-collapse min-w-[920px]">
              <thead>
                <tr className="bg-gray-50 border-b border-gray-200 text-[11px] font-bold uppercase tracking-wider text-gray-500">
                  <th className="px-4 py-3">Name</th>
                  <th className="px-4 py-3">Type of Service</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">NIN / Reference</th>
                  <th className="px-4 py-3">Requested Change</th>
                  <th className="px-4 py-3">Fee</th>
                  <th className="px-4 py-3">Clearance Note</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {historyRows.map((row) => {
                  const sDef = getCorrectionSession(row.service_type);
                  const stLower = String(row.status || 'pending').toLowerCase().trim();
                  const isCleared = !row.refunded && (stLower === 'completed' || stLower === 'cleared');
                  const applicantName = resolveCorrectionApplicantName(row);
                  const changeSummary = resolveCorrectionChangeSummary(row);
                  const trackingCode = row?.correction_details?.trackingId;
                  return (
                    <tr
                      key={row.id || row.reference}
                      className={`transition-colors ${isCleared ? 'bg-emerald-50/45 hover:bg-emerald-50/70' : 'bg-white hover:bg-gray-50/70'
                        }`}
                    >
                      <td className="px-4 py-3 align-middle">
                        <div className="font-bold text-gray-900 text-xs">
                          {applicantName}
                        </div>
                        {trackingCode && (
                          <div className="text-[10px] font-mono text-gray-500 mt-0.5">
                            Tracking: {trackingCode}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 align-middle whitespace-nowrap">
                        <span className="inline-flex items-center rounded-md bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-bold text-[#008751]">
                          {sDef.shortLabel}
                        </span>
                      </td>
                      <td className="px-4 py-3 align-middle whitespace-nowrap">
                        {getCorrectionStatusBadge(row.status, row.refunded)}
                      </td>
                      <td className="px-4 py-3 align-middle">
                        <div className="font-mono font-bold text-gray-900">
                          {row.query_value}
                        </div>
                        {row.reference && (
                          <div className="text-[10px] font-mono text-gray-400 mt-0.5">
                            {row.reference}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 align-middle max-w-[200px]">
                        <span className="text-[11px] font-medium text-gray-700 line-clamp-2">
                          {changeSummary}
                        </span>
                      </td>
                      <td className="px-4 py-3 align-middle font-mono font-bold text-gray-700 whitespace-nowrap">
                        {formatMoney(row.amount_charged || 0)}
                      </td>
                      <td className="px-4 py-3 align-middle max-w-[230px]">
                        <p className={`text-xs line-clamp-2 ${isCleared ? 'font-semibold text-[#15803d]' : 'text-gray-600'}`}>
                          {isCleared
                            ? row.reply || 'Correction Cleared — Updated successfully.'
                            : row.reply || 'Awaiting Admin processing.'}
                        </p>
                      </td>
                      <td className="px-4 py-3 align-middle text-[11px] text-gray-500 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3 w-3 text-gray-400" />
                          {new Date(row.created_at).toLocaleString()}
                        </span>
                      </td>
                      <td className="px-4 py-3 align-middle text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setDetailModal(row)}
                          className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#008751] hover:bg-[#007043] text-white px-3 py-1.5 text-[11px] font-bold cursor-pointer"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          View Reply
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Details & Reply Modal */}
      {detailModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div
            className="absolute inset-0 bg-black/60 backdrop-blur-xs"
            onClick={() => setDetailModal(null)}
          />
          <div className="relative z-10 w-full max-w-lg rounded-2xl bg-white border border-gray-200 shadow-2xl p-5 space-y-4 max-h-[88vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-gray-900">
                  {resolveCorrectionApplicantName(detailModal)}
                </h3>
                <div className="text-[11px] font-semibold text-[#008751] mt-0.5">
                  {getCorrectionSession(detailModal.service_type).label} •{' '}
                  <span className="font-mono text-gray-500">{detailModal.reference}</span>
                </div>
              </div>
              {getCorrectionStatusBadge(detailModal.status, detailModal.refunded)}
            </div>

            {detailModal.photo_data && (
              <div className="flex justify-center">
                <img
                  src={detailModal.photo_data}
                  alt="Applicant passport"
                  className="h-24 w-24 rounded-xl object-cover border border-gray-200"
                />
              </div>
            )}

            <div className="rounded-xl bg-emerald-50/70 border border-emerald-200 p-3 text-xs text-gray-800">
              <div className="font-bold text-[#008751] mb-1">Admin Status / Reply:</div>
              <p className="whitespace-pre-wrap">{detailModal.reply || 'Pending processing'}</p>
            </div>

            {detailModal.correction_details && (
              <pre className="rounded-xl bg-gray-50 border border-gray-200 p-3 text-[11px] font-mono text-gray-700 whitespace-pre-wrap overflow-x-auto">
                {formatCorrectionTemplateSummary(detailModal.correction_details, detailModal.reference)}
              </pre>
            )}

            <div className="flex items-center gap-2 pt-1">
              {detailModal.correction_details && (
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(
                      formatCorrectionTemplateSummary(detailModal.correction_details, detailModal.reference)
                    );
                    setCopiedRef(true);
                    setTimeout(() => setCopiedRef(false), 2000);
                  }}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#2563eb] hover:bg-[#1d4ed8] text-white px-4 py-2 text-xs font-bold cursor-pointer"
                >
                  {copiedRef ? <><Check className="h-3.5 w-3.5" /> Copied</> : <><Copy className="h-3.5 w-3.5" /> Copy Details</>}
                </button>
              )}
              <button
                type="button"
                onClick={() => setDetailModal(null)}
                className="flex-1 inline-flex items-center justify-center rounded-lg bg-slate-600 hover:bg-slate-700 text-white px-4 py-2 text-xs font-bold cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Consent & Agreement Gate Popup Modal */}
      {stage === 'agreement' && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="consent-agreement-title"
        >
          <div className="absolute inset-0 bg-black/65 backdrop-blur-xs" />
          <div className="relative z-10 w-full max-w-2xl rounded-2xl bg-white border border-gray-200 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
            {/* Modal Header */}
            <div className="px-5 py-4 bg-gradient-to-r from-[#0d4f2f] to-[#008751] text-white shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/15 shrink-0">
                  <ShieldCheck className="h-5 w-5 text-white" />
                </div>
                <div>
                  <h2 id="consent-agreement-title" className="text-base sm:text-lg font-extrabold">
                    Consent &amp; Agreement
                  </h2>
                  <p className="text-xs text-emerald-100">
                    Read the full agreement to continue
                  </p>
                </div>
              </div>
            </div>

            {/* Scrollable Agreement Body */}
            <div
              ref={agreementScrollRef}
              onScroll={checkAgreementScroll}
              className="p-5 overflow-y-auto max-h-[52vh] space-y-4 text-xs sm:text-[13px] leading-relaxed text-gray-700"
            >
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-3">
                <h3 className="text-sm font-black text-[#008751] tracking-wide uppercase">
                  NIN MODIFICATION SERVICE AGREEMENT
                </h3>
                <p className="font-semibold text-gray-800 mt-1">
                  Dear Valued Clients and Partners,
                </p>
                <p className="text-gray-600 mt-1">
                  Before submitting any NIN modification request through our platform, please read and understand the following terms and conditions carefully.
                </p>
              </div>

              <div className="space-y-1.5">
                <h4 className="font-extrabold text-gray-900">1. Existing Self-Service Account</h4>
                <p>
                  Before submitting a modification request, you must confirm that the client has not previously created or used a self-service account for NIN modification.
                </p>
                <p>
                  If the client already has a self-service account, we may be unable to process the request from our end.
                </p>
                <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 font-semibold text-amber-900">
                  Important: If a request cannot be processed because the client already has a self-service account, a service fee of ₦1,000 will be deducted before any applicable refund is processed.
                </p>
              </div>

              <div className="space-y-1.5">
                <h4 className="font-extrabold text-gray-900">2. Age Eligibility Requirements</h4>
                <p>
                  Please ensure that the client&apos;s NIN is eligible for modification before submitting a request.
                </p>
                <p>
                  NINs belonging to underage individuals cannot be processed for modification unless the required migration from child status to adult status has been completed, where applicable.
                </p>
                <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 font-semibold text-amber-900">
                  If an underage NIN is submitted without the required migration, a service fee of ₦1,000 will be deducted before any applicable refund is processed.
                </p>
                <p>
                  It is the client&apos;s responsibility to confirm eligibility before submitting a request.
                </p>
              </div>

              <div className="space-y-1.5">
                <h4 className="font-extrabold text-gray-900">3. NIMC Rejection and Refund Policy</h4>
                <p>
                  As an agent or service provider, you are responsible for explaining all the terms, conditions, eligibility requirements, and possible outcomes to your client before submitting a request.
                </p>
                <p>
                  Please understand that NIMC has the final authority to approve or reject NIN modification requests.
                </p>
                <p>
                  If NIMC rejects a modification request, the rejection does not automatically mean that myninverify.com performed the service incorrectly. A rejection may arise from previous changes made to the NIN, eligibility issues, or other reasons determined by NIMC.
                </p>
                <p>
                  Because NIMC does not refund us for rejected modification requests, refunds are not available for requests rejected by NIMC. Where possible, we may assist in seeking clarification or identifying a possible solution to the issue.
                </p>
                <p>
                  Please ensure your clients understand and accept these conditions before proceeding.
                </p>
              </div>

              <div className="space-y-1.5">
                <h4 className="font-extrabold text-gray-900">4. Client Acknowledgment</h4>
                <p>By submitting a NIN modification request, you confirm that:</p>
                <ul className="list-disc pl-5 space-y-1 text-gray-700">
                  <li>You have explained these terms and conditions to your client.</li>
                  <li>You have checked the client&apos;s eligibility and existing self-service account status.</li>
                  <li>You understand that NIMC has the final decision on modification approval.</li>
                  <li>You understand the applicable service fee deductions and refund limitations outlined above.</li>
                </ul>
              </div>

              <div className="rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-center space-y-0.5">
                <p className="font-semibold text-gray-800">
                  Thank you for your cooperation and for choosing myninverify.com.
                </p>
                <p className="font-black text-[#008751] tracking-wide">myninverify.com TEAM</p>
                <p className="text-[11px] font-semibold text-gray-500">
                  Fast • Secure • Reliable
                </p>
              </div>
            </div>

            {/* Clickable Actions Footer */}
            <div className="px-5 py-4 border-t border-gray-200 bg-gray-50 shrink-0 space-y-3">
              {hasScrolledAgreementToBottom ? (
                <p className="text-center text-xs font-bold text-[#008751]">
                  Thank you. You can now tap &quot;I Agreed&quot;.
                </p>
              ) : (
                <p className="text-center text-xs font-semibold text-amber-700">
                  Please scroll down to the end of the agreement to enable &quot;I Agreed&quot;.
                </p>
              )}
              <div className="grid grid-cols-2 gap-3">
                <Link
                  href="/dashboard"
                  className="inline-flex items-center justify-center rounded-xl border border-red-200 bg-white hover:bg-red-50 text-red-700 px-4 py-2.5 text-xs sm:text-sm font-bold transition-colors cursor-pointer"
                >
                  Not Agreed
                </Link>
                <button
                  type="button"
                  disabled={!hasScrolledAgreementToBottom}
                  onClick={() => setStage('verify_nin')}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-xs sm:text-sm font-bold shadow-xs transition-colors ${
                    hasScrolledAgreementToBottom
                      ? 'bg-[#008751] hover:bg-[#007043] text-white cursor-pointer'
                      : 'bg-gray-200 text-gray-400 cursor-not-allowed'
                  }`}
                >
                  <CheckCircle2 className="h-4 w-4" />
                  I Agreed
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </ContentWidthContainer>
  );
}
