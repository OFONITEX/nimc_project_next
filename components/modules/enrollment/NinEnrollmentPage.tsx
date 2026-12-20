'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  ArrowRight,
  UserPlus,
  User,
  Users,
  Calendar,
  AlertCircle,
  CheckCircle2,
  ShieldCheck,
  RefreshCw,
  Upload,
  X,
  Eye,
  Copy,
  Check,
  AlertTriangle,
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
  formatDobDmy,
  isValid11DigitPhone,
  isValidAlphabetSingleName,
  sanitize11DigitPhone,
  sanitizeAlphabetName,
} from '@/lib/dataCorrectionConfig';
import {
  ENROLLMENT_CATEGORIES,
  EnrollmentCategoryId,
  IPE_CLEARANCE_SURCHARGE,
  calculateAgeYears,
  formatEnrollmentTemplateSummary,
  getEnrollmentCategory,
  getEnrollmentCostBreakdown,
} from '@/lib/ninEnrollmentConfig';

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
  defaultViewYear = 2012,
  required,
}: {
  value: string;
  onChange: (isoDate: string) => void;
  defaultViewYear?: number;
  required?: boolean;
}) {
  const containerRef = React.useRef<HTMLDivElement | null>(null);
  const [isOpen, setIsOpen] = React.useState(false);
  const [textVal, setTextVal] = React.useState('');
  const [viewMonth, setViewMonth] = React.useState<number>(new Date().getMonth());
  const [viewYear, setViewYear] = React.useState<number>(defaultViewYear);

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
  const firstWeekday = new Date(viewYear, viewMonth, 1).getDay();
  const isCompleteInvalid = textVal.replace(/\D/g, '').length === 8 && !value;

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
      <div className="relative inline-flex items-center w-[160px] max-w-full">
        <Input
          type="text"
          inputMode="numeric"
          maxLength={10}
          value={textVal}
          onChange={(e) => handleTextChange(e.target.value)}
          placeholder="dd/mm/yyyy"
          className={`h-9 w-full bg-white pr-8 text-xs font-mono tracking-wide border-gray-200 focus:border-[#008751] ${
            isCompleteInvalid ? 'border-red-400 focus:border-red-500' : ''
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
          Enter a valid date in dd/mm/yyyy format (e.g. 14/05/2014).
        </p>
      )}

      {isOpen && (
        <div className="absolute left-0 top-full z-40 mt-1.5 w-64 rounded-xl border border-gray-200 bg-white p-3 shadow-xl">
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

          <div className="grid grid-cols-7 gap-0.5 text-center text-[10px] font-bold text-gray-400 mb-1">
            {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((w) => (
              <div key={w} className="py-0.5">{w}</div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-0.5 text-center">
            {Array.from({ length: firstWeekday }, (_, i) => (
              <div key={`pad-${i}`} />
            ))}
            {Array.from({ length: daysInViewMonth }, (_, idx) => {
              const dNum = idx + 1;
              const isSelected = selDay === dNum && selMonth === viewMonth && selYear === viewYear;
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
                  className={`h-7 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                    isSelected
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
    <select value={value} onChange={(e) => onChange(e.target.value)} className={dropdownCls} required={required}>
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
  const lgas = getLgasForState(selectedState);
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={dropdownCls}
      disabled={!selectedState}
      required={required}
    >
      <option value="">{selectedState ? placeholder : 'Select State first'}</option>
      {lgas.map((lga) => (
        <option key={lga} value={lga}>
          {lga}
        </option>
      ))}
    </select>
  );
}

function getEnrollmentStatusBadge(status?: string, refunded?: boolean) {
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

export function NinEnrollmentPage() {
  const dispatch = useAppDispatch();
  const currentUser = useAppSelector((state) => state.auth.currentUser);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  const [categoryId, setCategoryId] = React.useState<EnrollmentCategoryId>('child');
  const [hasPreviousNin, setHasPreviousNin] = React.useState<boolean>(false);
  const [previousNin, setPreviousNin] = React.useState('');
  const [dateOfBirth, setDateOfBirth] = React.useState('');

  // Personal Data (identical to DOB Correction section)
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

  // Tracking ID & Passport Photograph
  const [trackingId, setTrackingId] = React.useState('');
  const [passportPhoto, setPassportPhoto] = React.useState('');
  const [photoName, setPhotoName] = React.useState('');

  // Submit / payment / history state
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [submitPaySignal, setSubmitPaySignal] = React.useState(0);
  const [statusMsg, setStatusMsg] = React.useState<{
    type: 'success' | 'error';
    text: string;
    ref?: string;
  } | null>(null);
  const [historyRows, setHistoryRows] = React.useState<any[]>([]);
  const [isRefreshing, setIsRefreshing] = React.useState(false);
  const [viewRow, setViewRow] = React.useState<any | null>(null);
  const [copiedSummary, setCopiedSummary] = React.useState(false);

  const activeCategory = getEnrollmentCategory(categoryId);
  const { baseFee, ipeFee, total: totalCost } = getEnrollmentCostBreakdown(categoryId, hasPreviousNin);
  const walletBalanceNum = Number(currentUser?.wallet_balance ?? 0);
  const ageYears = React.useMemo(() => calculateAgeYears(dateOfBirth), [dateOfBirth]);
  const ageMismatch =
    ageYears !== null &&
    ((categoryId === 'child' && ageYears >= 16) || (categoryId === 'adult' && ageYears < 16));

  const loadHistory = React.useCallback(async () => {
    try {
      const { data: { session } } = await supabase.auth.getSession().catch(() => ({ data: { session: null } }));
      const token = session?.access_token;
      const resp = await fetch('/api/enrollment', {
        cache: 'no-store',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!resp.ok) return;
      const json = await resp.json().catch(() => null);
      if (json?.success && Array.isArray(json.rows)) {
        setHistoryRows(json.rows);
      }
    } catch {}
  }, []);

  React.useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setStatusMsg({ type: 'error', text: 'Passport photograph must be 2 MB or smaller.' });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setPassportPhoto(String(reader.result || ''));
      setPhotoName(file.name);
      setStatusMsg(null);
    };
    reader.readAsDataURL(file);
  };

  const resetFormFields = () => {
    setDateOfBirth('');
    setHasPreviousNin(false);
    setPreviousNin('');
    setSurname('');
    setFirstName('');
    setMiddleName('');
    setTown('');
    setState('');
    setLga('');
    setAddress('');
    setStateOfOrigin('');
    setLgaOfOrigin('');
    setPhoneNumber('');
    setFatherFirstName('');
    setFatherSurname('');
    setFatherTown('');
    setFatherState('');
    setFatherLga('');
    setMotherFirstName('');
    setMotherSurname('');
    setMotherMiddleName('');
    setMotherTown('');
    setMotherState('');
    setTrackingId('');
    setPassportPhoto('');
    setPhotoName('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);

    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateOfBirth) || ageYears === null) {
      setStatusMsg({
        type: 'error',
        text: 'Please enter or select a valid Date of Birth in dd/mm/yyyy format.',
      });
      return;
    }
    if (categoryId === 'child' && ageYears >= 16) {
      setStatusMsg({
        type: 'error',
        text: `Applicant is ${ageYears} years old. Switch to Adult Enrollment (16 years & above) — ₦30,000.`,
      });
      return;
    }
    if (categoryId === 'adult' && ageYears < 16) {
      setStatusMsg({
        type: 'error',
        text: `Applicant is ${ageYears} years old. Switch to Child Enrollment (below 16 years) — ₦20,000.`,
      });
      return;
    }

    const cleanPrevNin = previousNin.replace(/\D/g, '').trim();
    if (hasPreviousNin && cleanPrevNin && !/^\d{11}$/.test(cleanPrevNin)) {
      setStatusMsg({
        type: 'error',
        text: 'Previous NIN must be exactly 11 numeric digits (0-9) if provided.',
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
      setStatusMsg({ type: 'error', text: 'Personal Middle Name must contain only alphabets (A-Z).' });
      return;
    }
    if (!town.trim() || !state.trim() || !lga.trim() || !address.trim() || !stateOfOrigin.trim() || !lgaOfOrigin.trim()) {
      setStatusMsg({
        type: 'error',
        text: 'Please complete all Personal Data address, Town, State/FCT, and L.G.A dropdown selections.',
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
      setStatusMsg({ type: 'error', text: "Mother's Middle Name must contain only alphabets (A-Z)." });
      return;
    }
    if (!motherTown.trim() || !motherState.trim()) {
      setStatusMsg({
        type: 'error',
        text: "Please enter Mother's Town and select Mother's State/FCT.",
      });
      return;
    }

    if (walletBalanceNum < totalCost) {
      setStatusMsg({
        type: 'error',
        text: `Insufficient wallet balance (${formatMoney(walletBalanceNum)}). ${activeCategory.title}${hasPreviousNin ? ' + IPE Clearance' : ''} requires ${formatMoney(totalCost)}. Transfer to your virtual account or complete payment via Monnify to submit.`,
      });
      setSubmitPaySignal((s) => s + 1);
      return;
    }

    setIsSubmitting(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token;

      const resp = await fetch('/api/enrollment', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          categoryId,
          dateOfBirth,
          hasPreviousNin,
          previousNin: hasPreviousNin ? cleanPrevNin : '',
          trackingId,
          passportPhoto,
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
        }),
      });

      const result = await resp.json();
      if (result.success) {
        if (result.new_balance !== undefined) {
          dispatch(updateWalletBalance(Number(result.new_balance)));
        }
        setStatusMsg({
          type: 'success',
          text: `${activeCategory.title} submitted (${formatMoney(totalCost)} debited)${hasPreviousNin ? ' including ₦3,000 IPE Clearance' : ''}! Sent to Admin Desk for processing.`,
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
          text: result.error || 'Failed to submit NIN Appearance Enrollment.',
        });
      }
    } catch (err: any) {
      setStatusMsg({
        type: 'error',
        text: err?.message || 'Network error submitting NIN Appearance Enrollment.',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const labelCls = 'block text-[11px] font-bold text-gray-700 mb-1';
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
              <UserPlus className="h-5 w-5 text-[#008751]" />
              NIN Appearance Enrollment
            </h1>
            <span className="inline-flex items-center rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[10px] font-bold text-[#008751]">
              Non-Appearance Category
            </span>
          </div>
          <p className="text-xs text-muted-foreground mt-0.5">
            Child enrollment (below 16 years) and Adult enrollment (16 years &amp; above), with previous-NIN fact-check &amp; automatic IPE clearance fee calculation.
          </p>
        </div>

        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 px-4 py-2.5 shrink-0 flex flex-col justify-center">
          <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-800/80">
            Wallet Balance
          </span>
          <span className="text-base sm:text-lg font-black text-[#008751] font-mono">
            {formatMoney(walletBalanceNum)}
          </span>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5">
        {/* Category Selector */}
        <div className="rounded-2xl border border-black/10 bg-white p-4 sm:p-5 shadow-xs space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="text-xs font-bold text-gray-800">
              Select Enrollment Category <span className="text-red-500">*</span>
            </label>
            <span className="text-[11px] font-semibold text-gray-500">
              Charged from Wallet on Submission
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {ENROLLMENT_CATEGORIES.map((cat) => {
              const selected = categoryId === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => {
                    setCategoryId(cat.id);
                    setStatusMsg(null);
                  }}
                  className={`text-left rounded-xl border p-4 transition-all cursor-pointer ${
                    selected
                      ? 'border-[#008751] bg-emerald-50/60 ring-1 ring-[#008751] shadow-2xs'
                      : 'border-gray-200 bg-white hover:border-emerald-300 hover:bg-emerald-50/20'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-sm font-black text-gray-900">{cat.title}</div>
                      <div className="text-[11px] font-semibold text-emerald-700 mt-0.5">
                        {cat.ageRuleLabel}
                      </div>
                    </div>
                    <span
                      className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-black font-mono ${
                        selected
                          ? 'bg-[#008751] text-white'
                          : 'bg-gray-100 text-gray-800'
                      }`}
                    >
                      {formatMoney(cat.baseFee)}
                    </span>
                  </div>
                  <p className="text-[11px] text-gray-500 mt-2">{cat.subtitle}</p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Main Enrollment Form Card */}
        <div className="rounded-2xl border border-amber-300/80 bg-[#fffdf7] p-4 sm:p-5 shadow-xs space-y-5">
          {/* Header */}
          <div className="flex items-center gap-3 pb-3 border-b border-amber-200/70">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-100 border border-amber-200 text-amber-700">
              <UserPlus className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-black text-gray-900">
                {activeCategory.title} Form (Non-Appearance)
              </h2>
            </div>
          </div>

          {/* Fact-Check: Has Applicant Done NIN Before? */}
          <div className="rounded-xl border border-amber-300 bg-white p-4 space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-1.5 text-xs font-extrabold text-gray-900">
                  <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />
                  FACT-CHECK: Has this person done NIN enrollment before? <span className="text-red-500">*</span>
                </div>
                <p className="text-[11px] text-gray-600 mt-0.5">
                  We fact-check whether the applicant already has an existing NIN or prior capture. If yes, an additional{' '}
                  <strong className="text-amber-800">{formatMoney(IPE_CLEARANCE_SURCHARGE)}</strong> IPE Clearance fee is added automatically.
                </p>
              </div>
              <span className="inline-flex items-center rounded-full bg-amber-100 border border-amber-200 px-2.5 py-0.5 text-[10px] font-bold text-amber-900">
                IPE Clearance: +{formatMoney(IPE_CLEARANCE_SURCHARGE)}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setHasPreviousNin(false);
                  setPreviousNin('');
                }}
                className={`rounded-xl border px-3.5 py-2.5 text-left transition-all cursor-pointer ${
                  !hasPreviousNin
                    ? 'border-[#008751] bg-emerald-50 text-emerald-950 ring-1 ring-[#008751]'
                    : 'border-gray-200 bg-white text-gray-700 hover:border-gray-300'
                }`}
              >
                <div className="text-xs font-bold">No — First-Time Enrollment</div>
                <div className="text-[11px] opacity-80">No IPE clearance needed (+₦0.00)</div>
              </button>

              <button
                type="button"
                onClick={() => setHasPreviousNin(true)}
                className={`rounded-xl border px-3.5 py-2.5 text-left transition-all cursor-pointer ${
                  hasPreviousNin
                    ? 'border-amber-600 bg-amber-50 text-amber-950 ring-1 ring-amber-600'
                    : 'border-gray-200 bg-white text-gray-700 hover:border-amber-300'
                }`}
              >
                <div className="text-xs font-bold">Yes — Done NIN Before</div>
                <div className="text-[11px] text-amber-800 font-semibold">
                  Includes IPE Clearance (+{formatMoney(IPE_CLEARANCE_SURCHARGE)})
                </div>
              </button>
            </div>

            {hasPreviousNin && (
              <div className="rounded-lg border border-amber-200 bg-amber-50/60 p-3 grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label className={labelCls}>Previous NIN Number (if known)</label>
                    <span className="text-[10px] font-bold text-gray-500">{previousNin.length}/11 digits</span>
                  </div>
                  <Input
                    type="text"
                    inputMode="numeric"
                    maxLength={11}
                    placeholder="Optional 11-digit previous NIN"
                    value={previousNin}
                    onChange={(e) => setPreviousNin(e.target.value.replace(/\D/g, '').slice(0, 11))}
                    className={`${inputCls} font-mono`}
                  />
                </div>
                <div>
                  <label className={labelCls}>Previous Tracking ID (if available)</label>
                  <Input
                    placeholder="Enter previous 15-char tracking ID"
                    value={trackingId}
                    onChange={(e) => setTrackingId(e.target.value.trim().toUpperCase())}
                    className={`${inputCls} font-mono`}
                  />
                </div>
              </div>
            )}
          </div>

          {/* Date of Birth + Live Age Check */}
          <div className="rounded-xl border border-amber-200 bg-white p-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-xs font-extrabold text-gray-900">
                  APPLICANT DATE OF BIRTH <span className="text-red-500">*</span>
                </div>
                <p className="text-[11px] text-gray-500">
                  Single dd/mm/yyyy date selector — age is checked against {activeCategory.title} ({activeCategory.ageRuleLabel}).
                </p>
              </div>
              {ageYears !== null && (
                <span
                  className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                    ageMismatch
                      ? 'bg-red-100 text-red-700 border border-red-200'
                      : 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                  }`}
                >
                  Age: {ageYears} yrs · {ageMismatch ? `Switch to ${ageYears < 16 ? 'Child' : 'Adult'} Enrollment` : 'Eligible'}
                </span>
              )}
            </div>

            <DobDayMonthYearInput
              value={dateOfBirth}
              onChange={setDateOfBirth}
              defaultViewYear={categoryId === 'child' ? Math.max(CURRENT_YEAR - 8, 2010) : Math.max(CURRENT_YEAR - 25, 1995)}
              required
            />
          </div>

          {/* Section: PERSONAL DATA (Exact DOB Correction Fields) */}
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

          {/* Section: TRACKING ID (shown when not already filled in previous-NIN box) */}
          {!hasPreviousNin && (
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
          )}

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
                <span className="text-xs font-semibold text-gray-700">Click to upload passport photo</span>
                <span className="text-[10px] text-gray-400">JPG, PNG | Max 2 MB</span>
              </button>
            )}
          </div>
        </div>

        {/* Fee Breakdown Summary */}
        <div className="rounded-2xl border border-emerald-200 bg-white p-4 shadow-2xs space-y-2 text-xs">
          <div className="font-extrabold text-gray-900">Fee Summary</div>
          <div className="flex items-center justify-between text-gray-600">
            <span>{activeCategory.title} ({activeCategory.ageRuleLabel})</span>
            <span className="font-mono font-bold text-gray-900">{formatMoney(baseFee)}</span>
          </div>
          <div className="flex items-center justify-between text-gray-600">
            <span>IPE Clearance Surcharge ({hasPreviousNin ? 'Previous NIN exists' : 'First-time enrollment'})</span>
            <span className={`font-mono font-bold ${hasPreviousNin ? 'text-amber-700' : 'text-gray-400'}`}>
              {hasPreviousNin ? `+${formatMoney(ipeFee)}` : formatMoney(0)}
            </span>
          </div>
          <div className="flex items-center justify-between pt-2 border-t border-gray-100 text-sm font-black text-gray-900">
            <span>Total Wallet Charge</span>
            <span className="font-mono text-[#008751]">{formatMoney(totalCost)}</span>
          </div>
        </div>

        {/* Payment Gateway & Dedicated Virtual Account Connector */}
        <ServicePaymentConnector
          serviceLabel={`${activeCategory.title}${hasPreviousNin ? ' + IPE Clearance' : ''}`}
          requiredAmount={totalCost}
          redirectPath="/enrollment"
          launchGatewaySignal={submitPaySignal}
          onPaymentConfirmed={() => setStatusMsg(null)}
        />

        {statusMsg && (
          <div
            className={`flex items-start gap-2.5 rounded-xl border p-3.5 text-xs ${
              statusMsg.type === 'success'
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
                <div className="mt-1 font-mono text-[11px] opacity-85">Reference: {statusMsg.ref}</div>
              )}
            </div>
          </div>
        )}

        {/* Bottom Submit Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-2xl border border-black/10 bg-white px-4 py-3.5 shadow-2xs">
          <div className="flex items-center gap-2 text-[11px] text-gray-500">
            <ShieldCheck className="h-4 w-4 text-[#008751] shrink-0" />
            <span>
              Total: <strong className="text-gray-900">{formatMoney(totalCost)}</strong> • Tracking reference issued immediately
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

      {/* Live History Table */}
      <div className="rounded-2xl border border-black/10 bg-white shadow-xs overflow-hidden">
        <div className="flex items-center justify-between gap-3 px-4 py-3.5 border-b border-black/10">
          <div>
            <h3 className="text-sm font-bold text-gray-900">My NIN Enrollment Submissions</h3>
            <p className="text-[11px] text-gray-500">Live status updates for Child &amp; Adult enrollment requests</p>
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
            <div className="py-10 text-center text-xs text-gray-400 italic bg-gray-50/40">
              No NIN enrollment submissions yet.
            </div>
          ) : (
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-gray-200 bg-gray-50 text-[11px] font-bold uppercase tracking-wider text-gray-500">
                  <th className="px-4 py-3">Applicant Name</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">IPE Fact-Check</th>
                  <th className="px-4 py-3">Fee</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {historyRows.map((row) => {
                  const d = row.enrollment_details || {};
                  const cat = getEnrollmentCategory(d.categoryId || row.service_type);
                  const fullName = [row.last_name, row.first_name, row.middle_name].filter(Boolean).join(' ') || '—';
                  return (
                    <tr key={row.id || row.reference} className="hover:bg-gray-50/60">
                      <td className="px-4 py-3 font-bold text-gray-900">{fullName}</td>
                      <td className="px-4 py-3 text-gray-700">{cat.title}</td>
                      <td className="px-4 py-3">
                        {d.hasPreviousNin ? (
                          <span className="inline-flex items-center rounded-full bg-amber-50 border border-amber-200 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                            IPE +₦3,000
                          </span>
                        ) : (
                          <span className="text-[11px] text-gray-500">First-time</span>
                        )}
                      </td>
                      <td className="px-4 py-3 font-mono font-bold text-gray-900">
                        {formatMoney(row.amount_charged || d.totalFee || cat.baseFee)}
                      </td>
                      <td className="px-4 py-3">{getEnrollmentStatusBadge(row.status, row.refunded)}</td>
                      <td className="px-4 py-3 text-[11px] text-gray-500 whitespace-nowrap">
                        {row.created_at ? new Date(row.created_at).toLocaleString() : '—'}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setViewRow(row);
                            setCopiedSummary(false);
                          }}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#008751] hover:bg-[#007043] px-2.5 py-1 text-[11px] font-bold text-white cursor-pointer"
                        >
                          <Eye className="h-3 w-3" /> View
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

      {/* View Submission Details Modal */}
      {viewRow && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-2xl bg-white shadow-2xl border border-gray-200 overflow-hidden max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between px-4 py-3.5 border-b border-gray-200 bg-gray-50">
              <div className="font-bold text-sm text-gray-900">
                Enrollment Details · {viewRow.reference || ''}
              </div>
              <button
                type="button"
                onClick={() => setViewRow(null)}
                className="rounded-lg p-1 text-gray-500 hover:bg-gray-200 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-4 overflow-y-auto space-y-3 text-xs">
              {viewRow.photo_data && (
                <img
                  src={viewRow.photo_data}
                  alt="Applicant passport"
                  className="h-24 w-24 rounded-xl object-cover border border-gray-200"
                />
              )}
              <pre className="whitespace-pre-wrap rounded-xl border border-gray-200 bg-gray-50 p-3 font-mono text-[11px] text-gray-800">
                {formatEnrollmentTemplateSummary(viewRow)}
              </pre>
              {viewRow.reply && (
                <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-2.5 text-[11px] text-emerald-900">
                  <strong>Status Note:</strong> {viewRow.reply}
                </div>
              )}
            </div>
            <div className="flex items-center justify-end gap-2 px-4 py-3 border-t border-gray-200 bg-gray-50">
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(formatEnrollmentTemplateSummary(viewRow));
                  setCopiedSummary(true);
                  setTimeout(() => setCopiedSummary(false), 2000);
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-gray-300 bg-white hover:bg-gray-100 px-3 py-1.5 text-xs font-semibold text-gray-700 cursor-pointer"
              >
                {copiedSummary ? <Check className="h-3.5 w-3.5 text-[#008751]" /> : <Copy className="h-3.5 w-3.5" />}
                {copiedSummary ? 'Copied' : 'Copy Details'}
              </button>
              <button
                type="button"
                onClick={() => setViewRow(null)}
                className="rounded-lg bg-[#008751] hover:bg-[#007043] px-4 py-1.5 text-xs font-bold text-white cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </ContentWidthContainer>
  );
}
