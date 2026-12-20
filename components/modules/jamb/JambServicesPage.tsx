'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  ArrowRight,
  GraduationCap,
  CheckCircle2,
  AlertCircle,
  Clock,
  RefreshCw,
  ShieldCheck,
  Eye,
  Download,
  Upload,
  X,
  FileText,
  Award,
  Building2,
} from 'lucide-react';
import { ContentWidthContainer } from '@/components/ui/molecules/ContentWidthContainer';
import { Input } from '@/components/ui/atoms/Input';
import { useAppDispatch, useAppSelector } from '@/redux/hooks';
import { updateWalletBalance } from '@/redux/slices/authSlice';
import { supabase } from '@/lib/supabase/client';
import { ServicePaymentConnector } from '@/components/modules/fund/ServicePaymentConnector';
import {
  sanitize11DigitPhone,
  sanitizeAlphabetFullName,
} from '@/lib/dataCorrectionConfig';
import {
  JAMB_SERVICES,
  JAMB_YEARS,
  JambServiceId,
  formatJambTemplateSummary,
  getJambDeliverable,
  getJambPriceForRole,
  getJambService,
  getJambServiceByType,
  isValid11DigitPhone,
  isValidAlphabetFullName,
  isValidJambProfileOrReg,
} from '@/lib/jambServicesConfig';

function getServiceIcon(id: JambServiceId) {
  switch (id) {
    case 'result_slip':
      return <FileText className="h-4 w-4 shrink-0" />;
    case 'admission_letter':
      return <Award className="h-4 w-4 shrink-0" />;
    case 'course_institution':
      return <Building2 className="h-4 w-4 shrink-0" />;
    case 'olevel_upload':
      return <Upload className="h-4 w-4 shrink-0" />;
  }
}

function getJambStatusBadge(status?: string, refunded?: boolean) {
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

export function JambServicesPage() {
  const dispatch = useAppDispatch();
  const currentUser = useAppSelector((state) => state.auth.currentUser);
  const olevelInputRef = React.useRef<HTMLInputElement | null>(null);

  const [selectedServiceId, setSelectedServiceId] = React.useState<JambServiceId>('result_slip');
  const [showCostAlert, setShowCostAlert] = React.useState(true);
  const [showCapsAlert, setShowCapsAlert] = React.useState(true);

  // Common Fields
  const [fullName, setFullName] = React.useState('');
  const [profileOrRegNo, setProfileOrRegNo] = React.useState('');
  const [jambYear, setJambYear] = React.useState('2026');

  // Contact / Course & Institution fields
  const [phoneNumber, setPhoneNumber] = React.useState('');

  // Change of Course / Institution fields
  const [firstChoiceInstitution, setFirstChoiceInstitution] = React.useState('');
  const [firstChoiceCourse, setFirstChoiceCourse] = React.useState('');
  const [secondChoiceInstitution, setSecondChoiceInstitution] = React.useState('');
  const [secondChoiceCourse, setSecondChoiceCourse] = React.useState('');

  // O'Level Upload fields
  const [examType, setExamType] = React.useState('WAEC');
  const [sittingType, setSittingType] = React.useState('Single Sitting');
  const [examNumber, setExamNumber] = React.useState('');
  const [examYear, setExamYear] = React.useState('2025');
  const [olevelFileData, setOlevelFileData] = React.useState('');
  const [olevelFileName, setOlevelFileName] = React.useState('');

  // Submission & History
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [submitPaySignal, setSubmitPaySignal] = React.useState(0);
  const [statusMsg, setStatusMsg] = React.useState<{
    type: 'success' | 'error';
    text: string;
    ref?: string;
  } | null>(null);
  const [historyRows, setHistoryRows] = React.useState<any[]>([]);
  const [isRefreshing, setIsRefreshing] = React.useState(false);
  const [detailModal, setDetailModal] = React.useState<any | null>(null);

  const activeService = getJambService(selectedServiceId);
  const activeCost = getJambPriceForRole(activeService, currentUser?.role, currentUser?.email);
  const walletBalanceNum = Number(currentUser?.wallet_balance ?? 0);

  const formatNairaTwoDecimals = (val: number) =>
    `₦${Number(val || 0).toLocaleString('en-NG', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;

  const formatNairaWhole = (val: number) =>
    `₦${Number(val || 0).toLocaleString('en-NG')}`;

  const loadHistory = React.useCallback(async () => {
    try {
      if (!currentUser?.id && !currentUser?.email) {
        setHistoryRows([]);
        return;
      }
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const token = session?.access_token;
      const resp = await fetch('/api/jamb', {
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
      console.warn('JAMB history load error:', e);
    }
  }, [currentUser?.id, currentUser?.email]);

  React.useEffect(() => {
    loadHistory();
    const interval = setInterval(loadHistory, 15000);
    const onFocus = () => loadHistory();
    window.addEventListener('focus', onFocus);
    return () => {
      clearInterval(interval);
      window.removeEventListener('focus', onFocus);
    };
  }, [loadHistory]);

  React.useEffect(() => {
    if (!currentUser?.id && !currentUser?.email) return;
    const channel = supabase
      .channel(`jamb-live-${currentUser?.id || 'user'}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'verification_history' },
        (payload: any) => {
          const rec = payload?.new || payload?.old;
          if (!rec || String(rec.service_type || '').startsWith('jamb_')) {
            loadHistory();
          }
        }
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [currentUser?.id, currentUser?.email, loadHistory]);

  const handleOlevelFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) {
      setStatusMsg({ type: 'error', text: "O'Level slip file must be under 4MB." });
      return;
    }

    if (file.type === 'application/pdf') {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setOlevelFileData(reader.result);
          setOlevelFileName(file.name);
        }
      };
      reader.readAsDataURL(file);
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 900;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          setOlevelFileData(canvas.toDataURL('image/jpeg', 0.8));
          setOlevelFileName(file.name);
        } else if (typeof reader.result === 'string') {
          setOlevelFileData(reader.result);
          setOlevelFileName(file.name);
        }
      };
      if (typeof reader.result === 'string') img.src = reader.result;
    };
    reader.readAsDataURL(file);
  };

  const handleDownloadDeliverable = (dataUrl: string, fileName: string) => {
    if (!dataUrl) return;
    const link = document.createElement('a');
    link.href = dataUrl;
    if (dataUrl.startsWith('data:')) {
      link.download = fileName;
    } else {
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
    }
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const resetFieldsAfterSubmit = () => {
    setFullName('');
    setProfileOrRegNo('');
    setPhoneNumber('');
    setFirstChoiceInstitution('');
    setFirstChoiceCourse('');
    setSecondChoiceInstitution('');
    setSecondChoiceCourse('');
    setExamNumber('');
    setOlevelFileData('');
    setOlevelFileName('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);

    if (!isValidAlphabetFullName(fullName)) {
      setStatusMsg({ type: 'error', text: 'Full Name is required and must contain only alphabets (A-Z).' });
      return;
    }

    if (!jambYear) {
      setStatusMsg({ type: 'error', text: 'Please select a JAMB Year.' });
      return;
    }

    if (!isValidJambProfileOrReg(profileOrRegNo)) {
      setStatusMsg({
        type: 'error',
        text: 'Please enter a valid 8 to 20 character Profile Code or JAMB Registration Number (letters/digits only).',
      });
      return;
    }

    if (selectedServiceId === 'course_institution') {
      if (!firstChoiceInstitution.trim() || !firstChoiceCourse.trim()) {
        setStatusMsg({ type: 'error', text: '1st Choice Institution and 1st Choice Course are required.' });
        return;
      }
      if (!isValid11DigitPhone(phoneNumber)) {
        setStatusMsg({ type: 'error', text: 'Candidate Phone Number must be exactly 11 numeric digits (0-9).' });
        return;
      }
    }

    if (selectedServiceId === 'olevel_upload') {
      if (!examNumber.trim() || !examYear.trim()) {
        setStatusMsg({ type: 'error', text: "Exam Number and Exam Year are required for O'Level Upload." });
        return;
      }
    }

    if (activeCost > 0 && walletBalanceNum < activeCost) {
      setStatusMsg({
        type: 'error',
        text: `Insufficient wallet balance (${formatNairaTwoDecimals(walletBalanceNum)}). ${activeService.title} requires ${formatNairaTwoDecimals(activeCost)}. Transfer to your Dedicated Virtual Account or use Monnify Gateway above to submit.`,
      });
      setSubmitPaySignal((s) => s + 1);
      return;
    }

    setIsSubmitting(true);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const token = session?.access_token;

      const resp = await fetch('/api/jamb', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          serviceId: selectedServiceId,
          fullName: fullName.trim().toUpperCase(),
          profileOrRegNo: profileOrRegNo.replace(/\s+/g, '').trim().toUpperCase(),
          jambYear,
          phoneNumber: phoneNumber.replace(/\D/g, '').trim(),
          firstChoiceInstitution: firstChoiceInstitution.trim(),
          firstChoiceCourse: firstChoiceCourse.trim(),
          secondChoiceInstitution: secondChoiceInstitution.trim(),
          secondChoiceCourse: secondChoiceCourse.trim(),
          examType,
          sittingType,
          examNumber: examNumber.trim().toUpperCase(),
          examYear: examYear.trim(),
          olevelFileData,
          olevelFileName,
        }),
      });

      const result = await resp.json();
      if (result?.success) {
        if (result.new_balance !== undefined && result.new_balance !== null) {
          dispatch(updateWalletBalance(Number(result.new_balance)));
        }
        setStatusMsg({
          type: 'success',
          text: `${activeService.title} submitted (${formatNairaTwoDecimals(activeCost)} debited)! Sent to Admin Queue for live fulfillment.`,
          ref: result.reference,
        });
        resetFieldsAfterSubmit();
        loadHistory();
      } else {
        if (resp.status === 402 || /insufficient/i.test(String(result?.error || ''))) {
          setSubmitPaySignal((s) => s + 1);
        }
        setStatusMsg({
          type: 'error',
          text: result?.error || `Failed to submit ${activeService.title}.`,
        });
      }
    } catch (err: any) {
      setStatusMsg({
        type: 'error',
        text: err?.message || 'Network error while submitting JAMB service request.',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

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
              <GraduationCap className="h-5 w-5 text-[#008751]" />
              JAMB Services
            </h1>
            <span className="inline-flex items-center rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[10px] font-bold text-[#008751]">
              Live Admin Fulfillment
            </span>
          </div>
          <p className="text-xs text-muted-foreground mt-0.5">
            Original Result Slip print out, Admission Letter print out, Change of Course/Institution, and O&apos;Level Upload.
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

      {/* Service Selection Cards */}
      <div className="rounded-2xl border border-black/10 bg-white p-4 sm:p-5 shadow-xs space-y-3">
        <div className="flex items-center justify-between gap-2">
          <label className="text-xs font-bold text-gray-800">
            Select JAMB Service <span className="text-red-500">*</span>
          </label>
          <span className="text-[11px] font-semibold text-gray-500">
            Fixed Flat Rate Across All Accounts
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {JAMB_SERVICES.map((svc) => {
            const selected = selectedServiceId === svc.id;
            const rolePrice = getJambPriceForRole(svc, currentUser?.role, currentUser?.email);
            return (
              <button
                key={svc.id}
                type="button"
                onClick={() => {
                  setSelectedServiceId(svc.id);
                  setShowCostAlert(true);
                  setShowCapsAlert(true);
                  setStatusMsg(null);
                }}
                className={`rounded-xl border px-3 py-3 text-left transition-all cursor-pointer flex flex-col justify-between gap-2 ${
                  selected
                    ? 'bg-[#008751] border-[#008751] text-white shadow-sm'
                    : 'bg-white border-gray-200 text-gray-800 hover:border-[#008751]/60 hover:bg-emerald-50/30'
                }`}
              >
                <div className="flex items-center gap-2">
                  <span
                    className={`flex h-7 w-7 items-center justify-center rounded-lg ${
                      selected ? 'bg-white/15 text-white' : 'bg-emerald-50 text-[#008751]'
                    }`}
                  >
                    {getServiceIcon(svc.id)}
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold leading-tight truncate">{svc.shortLabel}</div>
                    <div className={`text-[10px] truncate ${selected ? 'text-emerald-100' : 'text-gray-500'}`}>
                      {svc.title}
                    </div>
                  </div>
                </div>
                <div className={`text-xs font-black font-mono ${selected ? 'text-emerald-50' : 'text-[#008751]'}`}>
                  {formatNairaTwoDecimals(rolePrice)}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Submission Form Card (Matches Screenshot Layout) */}
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="rounded-2xl border border-black/10 bg-white p-5 sm:p-6 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 pb-3">
            <div>
              <h2 className="text-base sm:text-lg font-black text-gray-800">
                &gt; {activeService.headingTitle}
              </h2>
              <p className="text-xs text-gray-500 mt-0.5">{activeService.subtitle}</p>
            </div>
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 px-2.5 py-1 text-[11px] font-bold text-amber-900">
              <Clock className="h-3 w-3" />
              {activeService.durationNote}
            </span>
          </div>

          {/* Screenshot Dismissible Cost Notice */}
          {showCostAlert && (
            <div className="flex items-center justify-between gap-3 rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs sm:text-sm font-semibold text-rose-900">
              <span>
                This Service will cost you (<strong>{formatNairaWhole(activeCost)}</strong>)
              </span>
              <button
                type="button"
                onClick={() => setShowCostAlert(false)}
                aria-label="Dismiss fee notice"
                className="text-rose-500 hover:text-rose-700 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {/* Screenshot Admission CAPS SMS Acceptance Warning */}
          {activeService.capsNotice && showCapsAlert && (
            <div className="flex items-start justify-between gap-3 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-xs sm:text-sm text-rose-900 leading-relaxed">
              <span>{activeService.capsNotice}</span>
              <button
                type="button"
                onClick={() => setShowCapsAlert(false)}
                aria-label="Dismiss CAPS notice"
                className="text-rose-500 hover:text-rose-700 shrink-0 mt-0.5 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {/* Common Field: Full Name */}
          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1.5">
              Full Name<span className="text-red-500">*</span>
            </label>
            <Input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(sanitizeAlphabetFullName(e.target.value))}
              placeholder="eg. Ibrahim Musa Idi"
              className="h-11 text-sm bg-white border-gray-300 focus:border-[#008751]"
              required
            />
            <p className="text-[11px] text-gray-400 mt-1">Alphabets only (A-Z)</p>
          </div>

          {/* Profile Code / JAMB REG. No. Input */}
          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1.5">
              Profile Code / JAMB REG. No.<span className="text-red-500">*</span>
            </label>
            <Input
              type="text"
              value={profileOrRegNo}
              onChange={(e) =>
                setProfileOrRegNo(e.target.value.replace(/[^A-Za-z0-9]/g, '').slice(0, 20).toUpperCase())
              }
              placeholder="Profile Code / Jamb REG NO."
              className="h-11 font-mono text-sm bg-white border-gray-300 focus:border-[#008751]"
              required
            />
          </div>

          {/* Select JAMB Year Dropdown */}
          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1.5">
              Select JAMB Year<span className="text-red-500">*</span>
            </label>
            <select
              value={jambYear}
              onChange={(e) => setJambYear(e.target.value)}
              required
              className="h-11 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-900 focus:border-[#008751] focus:outline-none"
            >
              <option value="">...Select Year</option>
              {JAMB_YEARS.map((yr) => (
                <option key={yr} value={yr}>
                  {yr}
                </option>
              ))}
            </select>
          </div>

          {/* Extra fields for Change of Course / Institution */}
          {selectedServiceId === 'course_institution' && (
            <div className="space-y-4 pt-2 border-t border-gray-100">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1.5">
                    1st Choice Institution<span className="text-red-500">*</span>
                  </label>
                  <Input
                    type="text"
                    value={firstChoiceInstitution}
                    onChange={(e) => setFirstChoiceInstitution(e.target.value)}
                    placeholder="e.g. University of Lagos"
                    className="h-10 text-sm bg-white border-gray-300 focus:border-[#008751]"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1.5">
                    1st Choice Course<span className="text-red-500">*</span>
                  </label>
                  <Input
                    type="text"
                    value={firstChoiceCourse}
                    onChange={(e) => setFirstChoiceCourse(e.target.value)}
                    placeholder="e.g. Computer Science"
                    className="h-10 text-sm bg-white border-gray-300 focus:border-[#008751]"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1.5">
                    2nd Choice Institution (Optional)
                  </label>
                  <Input
                    type="text"
                    value={secondChoiceInstitution}
                    onChange={(e) => setSecondChoiceInstitution(e.target.value)}
                    placeholder="Optional fallback institution"
                    className="h-10 text-sm bg-white border-gray-300 focus:border-[#008751]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1.5">
                    2nd Choice Course (Optional)
                  </label>
                  <Input
                    type="text"
                    value={secondChoiceCourse}
                    onChange={(e) => setSecondChoiceCourse(e.target.value)}
                    placeholder="Optional fallback course"
                    className="h-10 text-sm bg-white border-gray-300 focus:border-[#008751]"
                  />
                </div>
              </div>
              <div>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <label className="text-xs font-bold text-gray-700">
                    Candidate Phone Number<span className="text-red-500">*</span>
                  </label>
                  <span className="text-[11px] font-bold text-gray-400">
                    {phoneNumber.length} / 11 digits
                  </span>
                </div>
                <Input
                  type="text"
                  inputMode="numeric"
                  maxLength={11}
                  value={phoneNumber}
                  onChange={(e) => setPhoneNumber(sanitize11DigitPhone(e.target.value))}
                  placeholder="e.g. 08012345678"
                  className="h-10 font-mono text-sm bg-white border-gray-300 focus:border-[#008751]"
                  required
                />
              </div>
            </div>
          )}

          {/* Extra fields for O'Level Result Upload */}
          {selectedServiceId === 'olevel_upload' && (
            <div className="space-y-4 pt-2 border-t border-gray-100">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1.5">
                    Exam Type<span className="text-red-500">*</span>
                  </label>
                  <select
                    value={examType}
                    onChange={(e) => setExamType(e.target.value)}
                    className="h-10 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-900 focus:border-[#008751] focus:outline-none"
                  >
                    <option value="WAEC">WAEC</option>
                    <option value="NECO">NECO</option>
                    <option value="NABTEB">NABTEB</option>
                    <option value="WAEC GCE">WAEC GCE (Private)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1.5">
                    Sitting Type<span className="text-red-500">*</span>
                  </label>
                  <select
                    value={sittingType}
                    onChange={(e) => setSittingType(e.target.value)}
                    className="h-10 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-900 focus:border-[#008751] focus:outline-none"
                  >
                    <option value="Single Sitting">Single Sitting</option>
                    <option value="Combined (2 Sittings)">Combined (2 Sittings)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1.5">
                    Exam Number<span className="text-red-500">*</span>
                  </label>
                  <Input
                    type="text"
                    value={examNumber}
                    onChange={(e) => setExamNumber(e.target.value.toUpperCase())}
                    placeholder="e.g. 4250101001"
                    className="h-10 font-mono text-sm bg-white border-gray-300 focus:border-[#008751]"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1.5">
                    Exam Year<span className="text-red-500">*</span>
                  </label>
                  <select
                    value={examYear}
                    onChange={(e) => setExamYear(e.target.value)}
                    className="h-10 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-900 focus:border-[#008751] focus:outline-none"
                  >
                    {JAMB_YEARS.map((yr) => (
                      <option key={yr} value={yr}>
                        {yr}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1.5">
                  Upload O&apos;Level Result Slip / Statement (Optional PDF or Image, max 4MB)
                </label>
                <div className="flex flex-wrap items-center gap-3">
                  <input
                    ref={olevelInputRef}
                    type="file"
                    accept="image/*,application/pdf"
                    onChange={handleOlevelFileUpload}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => olevelInputRef.current?.click()}
                    className="inline-flex items-center gap-2 rounded-lg border border-dashed border-gray-300 bg-gray-50 hover:bg-gray-100 px-4 py-2 text-xs font-semibold text-gray-700 cursor-pointer"
                  >
                    <Upload className="h-3.5 w-3.5 text-[#008751]" />
                    {olevelFileName ? `Selected: ${olevelFileName}` : 'Choose Result File (PDF / Image)'}
                  </button>
                  {olevelFileData && (
                    <button
                      type="button"
                      onClick={() => {
                        setOlevelFileData('');
                        setOlevelFileName('');
                      }}
                      className="text-xs font-semibold text-red-600 hover:underline cursor-pointer"
                    >
                      Remove
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Virtual Account & Monnify Payment Gateway Connector */}
          <ServicePaymentConnector
            serviceLabel={activeService.title}
            requiredAmount={activeCost}
            redirectPath="/jamb"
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
                  <div className="mt-1 font-mono text-[11px] opacity-85">
                    Reference: {statusMsg.ref}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Submit Work Button */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-2 border-t border-gray-100">
            <div className="flex items-center gap-2 text-[11px] text-gray-500">
              <ShieldCheck className="h-4 w-4 text-[#008751] shrink-0" />
              <span>
                Wallet Balance: <strong>{formatNairaTwoDecimals(walletBalanceNum)}</strong>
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
                  Submitting Work...
                </>
              ) : (
                <>
                  Submit Work ({formatNairaWhole(activeCost)})
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </div>
        </div>
      </form>

      {/* Live Streaming JAMB Submissions Table */}
      <div className="rounded-2xl border border-black/10 bg-white shadow-xs overflow-hidden">
        <div className="flex items-center justify-between gap-3 px-4 py-3.5 border-b border-black/10">
          <div>
            <h3 className="text-sm font-bold text-gray-900">
              My JAMB Service Submissions
            </h3>
            <p className="text-[11px] text-gray-500">
              Real-time status stream &amp; PDF downloads from Admin JAMB Desk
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
            <div className="py-10 text-center text-xs text-gray-400 italic bg-gray-50/40">
              No JAMB service submissions yet.
            </div>
          ) : (
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-gray-200 bg-gray-50 text-[11px] font-bold uppercase tracking-wider text-gray-500">
                  <th className="px-4 py-3">Candidate Name</th>
                  <th className="px-4 py-3">Type of Service</th>
                  <th className="px-4 py-3">Profile Code / Reg No.</th>
                  <th className="px-4 py-3">Fee</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {historyRows.map((row) => {
                  const svcDef = getJambServiceByType(row.service_type);
                  const d = row.jamb_details || {};
                  const deliverable = getJambDeliverable(row);
                  const candidateName = d.fullName || row.first_name || '—';

                  return (
                    <tr key={row.id || row.reference} className="hover:bg-gray-50/70 transition-colors">
                      <td className="px-4 py-3 font-bold text-gray-900 whitespace-nowrap">
                        {candidateName}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-gray-800">
                          {d.serviceTitle || svcDef?.title || row.service_type}
                        </div>
                        {d.jambYear && (
                          <div className="text-[11px] text-gray-500">Year: {d.jambYear}</div>
                        )}
                      </td>
                      <td className="px-4 py-3 font-mono text-gray-700 whitespace-nowrap">
                        {d.profileOrRegNo || row.query_value || '—'}
                      </td>
                      <td className="px-4 py-3 font-mono font-bold text-[#008751] whitespace-nowrap">
                        {formatNairaTwoDecimals(Number(row.amount_charged || 0))}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {getJambStatusBadge(row.status, row.refunded)}
                      </td>
                      <td className="px-4 py-3 text-[11px] text-gray-500 whitespace-nowrap">
                        {row.created_at ? new Date(row.created_at).toLocaleString() : '—'}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {deliverable && (
                            <button
                              type="button"
                              onClick={() => handleDownloadDeliverable(deliverable.dataUrl, deliverable.fileName)}
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 border border-emerald-300 hover:bg-emerald-100 text-[#008751] px-2.5 py-1.5 text-[11px] font-bold cursor-pointer"
                            >
                              <Download className="h-3 w-3" />
                              Download
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setDetailModal(row)}
                            className="inline-flex items-center gap-1 rounded-lg bg-[#008751] hover:bg-[#007043] text-white px-3 py-1.5 text-[11px] font-bold cursor-pointer"
                          >
                            <Eye className="h-3 w-3" />
                            View Reply
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* View Reply & Document Download Modal */}
      {detailModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div
            className="absolute inset-0 bg-black/60 backdrop-blur-xs"
            onClick={() => setDetailModal(null)}
          />
          <div className="relative z-10 w-full max-w-lg rounded-2xl bg-white border border-gray-200 shadow-2xl p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-gray-900">
                  {detailModal.jamb_details?.serviceTitle ||
                    getJambServiceByType(detailModal.service_type)?.title ||
                    'JAMB Service Request'}
                </h3>
                <div className="text-[11px] font-mono text-gray-500">{detailModal.reference}</div>
              </div>
              {getJambStatusBadge(detailModal.status, detailModal.refunded)}
            </div>

            <pre className="rounded-xl bg-gray-50 border border-gray-200 p-3 text-xs font-mono whitespace-pre-wrap text-gray-800 max-h-60 overflow-y-auto">
              {formatJambTemplateSummary(detailModal)}
            </pre>

            <div className="rounded-xl bg-emerald-50/70 border border-emerald-200 p-3 text-xs text-gray-800">
              <div className="font-bold text-[#008751] mb-1">Admin Status / Reply:</div>
              <p className="whitespace-pre-wrap">{detailModal.reply || 'Pending Admin processing'}</p>
            </div>

            {getJambDeliverable(detailModal) && (
              <button
                type="button"
                onClick={() => {
                  const del = getJambDeliverable(detailModal)!;
                  handleDownloadDeliverable(del.dataUrl, del.fileName);
                }}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#008751] hover:bg-[#007043] text-white px-4 py-2.5 text-xs font-bold cursor-pointer"
              >
                <Download className="h-4 w-4" />
                Download Official Document ({getJambDeliverable(detailModal)!.fileName})
              </button>
            )}

            <button
              type="button"
              onClick={() => setDetailModal(null)}
              className="w-full rounded-lg bg-slate-600 hover:bg-slate-700 text-white px-4 py-2.5 text-xs font-bold cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </ContentWidthContainer>
  );
}
