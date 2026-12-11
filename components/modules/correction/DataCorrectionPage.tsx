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
} from 'lucide-react';
import { ContentWidthContainer } from '@/components/ui/molecules/ContentWidthContainer';
import { Input } from '@/components/ui/atoms/Input';
import { useAppDispatch, useAppSelector } from '@/redux/hooks';
import { updateWalletBalance } from '@/redux/slices/authSlice';
import { formatMoney } from '@/helpers/format/formatMoney';
import { supabase } from '@/lib/supabase/client';
import {
  CORRECTION_SESSIONS,
  CorrectionSessionType,
  formatCorrectionTemplateSummary,
  getCorrectionPriceForRole,
  getCorrectionSession,
  usesQuickCorrectionFields,
} from '@/lib/dataCorrectionConfig';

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
      <span className="inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold bg-[#dcfce7] text-[#15803d] border border-[#bbf7d0]">
        Completed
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

  const activeSession = getCorrectionSession(modType);
  const isQuickMode = usesQuickCorrectionFields(modType);
  const activeCost = getCorrectionPriceForRole(
    activeSession,
    currentUser?.role,
    currentUser?.email
  );

  const loadHistory = React.useCallback(async () => {
    if (!currentUser?.id && !currentUser?.email) return;
    try {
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
  }, [loadHistory]);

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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);

    const cleanNin = nin.replace(/\D/g, '').trim();
    if (!/^\d{11}$/.test(cleanNin)) {
      setStatusMsg({ type: 'error', text: 'NIN must be exactly 11 numeric digits (0-9).' });
      return;
    }

    if (isQuickMode) {
      if (modType === 'name' && !newName.trim()) {
        setStatusMsg({ type: 'error', text: 'New Name is required.' });
        return;
      }
      if (modType === 'phone' && !newPhone.trim()) {
        setStatusMsg({ type: 'error', text: 'New Phone Number is required.' });
        return;
      }
      if (modType === 'address' && !newAddress.trim()) {
        setStatusMsg({ type: 'error', text: 'New Address is required.' });
        return;
      }
      if (!/^\S+@\S+\.\S+$/.test(newEmail.trim())) {
        setStatusMsg({ type: 'error', text: 'Please enter a valid New Email address.' });
        return;
      }
      if (!emailPassword.trim()) {
        setStatusMsg({ type: 'error', text: 'Email Password is required.' });
        return;
      }
    } else if (!surname.trim() || !firstName.trim() || !phoneNumber.trim()) {
      setStatusMsg({
        type: 'error',
        text: 'Please fill in your Personal Data (Surname, First Name, and Phone Number).',
      });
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
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-[#008751] transition-colors mb-1.5"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Dashboard
          </Link>
          <h1 className="text-xl sm:text-2xl font-black tracking-tight text-foreground flex items-center gap-2">
            <FileEdit className="h-5 w-5 text-[#008751]" />
            NIN Data Correction
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Submit Date of Birth, Name, Phone Number, Address, and LGA of Origin correction requests directly to the Admin processing desk.
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5">
        {/* Card 1: 11 Digit NIN & Select Modification Type */}
        <div className="rounded-2xl border border-black/10 bg-white p-4 sm:p-6 shadow-xs space-y-4">
          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <label className="text-xs font-bold text-gray-800">
                11 Digit NIN Number <span className="text-red-500">*</span>
              </label>
              <span
                className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                  nin.length === 11
                    ? 'bg-[#dcfce7] text-[#15803d]'
                    : 'bg-gray-100 text-gray-500'
                }`}
              >
                {nin.length} / 11 digits
              </span>
            </div>
            <Input
              type="text"
              inputMode="numeric"
              maxLength={11}
              value={nin}
              onChange={(e) => setNin(e.target.value.replace(/\D/g, '').slice(0, 11))}
              placeholder="e.g. 10293847561"
              className="h-11 font-mono text-sm tracking-wider bg-white border-gray-300 focus:border-[#008751]"
              required
            />
            <p className="text-[11px] text-gray-400 mt-1">
              Must be exactly 11 numeric digits (0-9)
            </p>
          </div>

          <div className="border-t border-gray-100 pt-4">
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
                    className={`rounded-xl border px-3 py-2.5 text-center transition-all cursor-pointer flex flex-col items-center justify-center min-h-[58px] ${
                      isSelected
                        ? 'bg-[#008751] border-[#008751] text-white shadow-sm'
                        : 'bg-white border-gray-200 text-gray-800 hover:border-[#008751]/60 hover:bg-emerald-50/30'
                    }`}
                  >
                    <span className="text-[11px] font-bold leading-tight">{s.label}</span>
                    {sPrice > 0 ? (
                      <span
                        className={`text-[11px] font-extrabold mt-0.5 ${
                          isSelected ? 'text-white/95' : 'text-[#008751]'
                        }`}
                      >
                        {formatMoney(sPrice)}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Card 2: Modification Form matching template */}
        <div className="rounded-2xl border-2 border-amber-300/80 bg-[#fffdf7] p-4 sm:p-6 shadow-xs space-y-5">
          {/* Form Header */}
          <div className="flex items-start gap-3 pb-3 border-b border-amber-200/70">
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
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <label className="text-xs font-bold text-gray-800">
                      Old DOB <span className="text-red-500">*</span>
                    </label>
                    <span className="rounded-full bg-rose-100 text-rose-700 px-2 py-0.5 text-[10px] font-semibold">
                      Current record on file
                    </span>
                  </div>
                  <Input
                    type="date"
                    value={oldDob}
                    onChange={(e) => setOldDob(e.target.value)}
                    className={inputCls}
                    required
                  />
                  <p className="text-[10px] text-gray-400 mt-1">
                    Verify exact date of birth on your NIN profile
                  </p>
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <label className="text-xs font-bold text-gray-800">
                      New DOB <span className="text-red-500">*</span>
                    </label>
                    <span className="rounded-full bg-emerald-100 text-emerald-700 px-2 py-0.5 text-[10px] font-semibold">
                      Target new date
                    </span>
                  </div>
                  <Input
                    type="date"
                    value={newDob}
                    onChange={(e) => setNewDob(e.target.value)}
                    className={inputCls}
                    required
                  />
                  <p className="text-[10px] text-gray-400 mt-1">
                    {modType === 'dob_above_5'
                      ? 'Target date of birth (> 5 years difference from Old DOB)'
                      : 'Select date of birth to be updated on NIMC database'}
                  </p>
                </div>
              </div>
            )}

            {isQuickMode && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-1">
                <div>
                  <label className={labelCls}>
                    {modType === 'name'
                      ? 'New Name'
                      : modType === 'phone'
                        ? 'New Phone Number'
                        : 'New Address'}{' '}
                    <span className="text-red-500">*</span>
                  </label>
                  {modType === 'name' ? (
                    <Input
                      placeholder="Enter new full name"
                      value={newName}
                      onChange={(e) => setNewName(e.target.value)}
                      className={inputCls}
                      required
                    />
                  ) : modType === 'phone' ? (
                    <Input
                      type="tel"
                      placeholder="e.g. 08098765432"
                      value={newPhone}
                      onChange={(e) => setNewPhone(e.target.value)}
                      className={inputCls}
                      required
                    />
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
                    onChange={(e) => setNewEmail(e.target.value)}
                    className={inputCls}
                    required
                  />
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
                    <Input placeholder="Current State of Origin" value={oldStateOfOrigin} onChange={(e) => setOldStateOfOrigin(e.target.value)} className={inputCls} />
                    <Input placeholder="Current L.G.A of Origin" value={oldLgaOfOrigin} onChange={(e) => setOldLgaOfOrigin(e.target.value)} className={inputCls} />
                  </div>
                </div>
                <div className="space-y-2">
                  <span className="inline-block rounded-full bg-emerald-100 text-emerald-700 px-2 py-0.5 text-[10px] font-bold">
                    Target New State &amp; LGA of Origin *
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    <Input placeholder="New State of Origin *" value={newStateOfOrigin} onChange={(e) => setNewStateOfOrigin(e.target.value)} className={inputCls} required />
                    <Input placeholder="New L.G.A of Origin *" value={newLgaOfOrigin} onChange={(e) => setNewLgaOfOrigin(e.target.value)} className={inputCls} required />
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
                <Input placeholder="Surname" value={surname} onChange={(e) => setSurname(e.target.value)} className={inputCls} required />
              </div>
              <div>
                <label className={labelCls}>First Name <span className="text-red-500">*</span></label>
                <Input placeholder="First Name" value={firstName} onChange={(e) => setFirstName(e.target.value)} className={inputCls} required />
              </div>
              <div>
                <label className={labelCls}>Middle Name</label>
                <Input placeholder="Middle Name" value={middleName} onChange={(e) => setMiddleName(e.target.value)} className={inputCls} />
              </div>

              <div>
                <label className={labelCls}>Town <span className="text-red-500">*</span></label>
                <Input placeholder="Town" value={town} onChange={(e) => setTown(e.target.value)} className={inputCls} required />
              </div>
              <div>
                <label className={labelCls}>State <span className="text-red-500">*</span></label>
                <Input placeholder="State" value={state} onChange={(e) => setState(e.target.value)} className={inputCls} required />
              </div>
              <div>
                <label className={labelCls}>L.G.A <span className="text-red-500">*</span></label>
                <Input placeholder="L.G.A" value={lga} onChange={(e) => setLga(e.target.value)} className={inputCls} required />
              </div>

              <div>
                <label className={labelCls}>Address <span className="text-red-500">*</span></label>
                <Input placeholder="Address" value={address} onChange={(e) => setAddress(e.target.value)} className={inputCls} required />
              </div>
              <div>
                <label className={labelCls}>State of Origin <span className="text-red-500">*</span></label>
                <Input placeholder="State of Origin" value={stateOfOrigin} onChange={(e) => setStateOfOrigin(e.target.value)} className={inputCls} required />
              </div>
              <div>
                <label className={labelCls}>L.G.A of Origin <span className="text-red-500">*</span></label>
                <Input placeholder="L.G.A of Origin" value={lgaOfOrigin} onChange={(e) => setLgaOfOrigin(e.target.value)} className={inputCls} required />
              </div>

              <div>
                <label className={labelCls}>Phone Number <span className="text-red-500">*</span></label>
                <Input type="tel" placeholder="Phone Number" value={phoneNumber} onChange={(e) => setPhoneNumber(e.target.value)} className={inputCls} required />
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
                <Input placeholder="First Name" value={fatherFirstName} onChange={(e) => setFatherFirstName(e.target.value)} className={inputCls} required />
              </div>
              <div>
                <label className={labelCls}>Surname <span className="text-red-500">*</span></label>
                <Input placeholder="Surname" value={fatherSurname} onChange={(e) => setFatherSurname(e.target.value)} className={inputCls} required />
              </div>
              <div>
                <label className={labelCls}>Town <span className="text-red-500">*</span></label>
                <Input placeholder="Town" value={fatherTown} onChange={(e) => setFatherTown(e.target.value)} className={inputCls} required />
              </div>
              <div>
                <label className={labelCls}>State <span className="text-red-500">*</span></label>
                <Input placeholder="State" value={fatherState} onChange={(e) => setFatherState(e.target.value)} className={inputCls} required />
              </div>
              <div>
                <label className={labelCls}>L.G.A <span className="text-red-500">*</span></label>
                <Input placeholder="L.G.A" value={fatherLga} onChange={(e) => setFatherLga(e.target.value)} className={inputCls} required />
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
                <Input placeholder="First Name" value={motherFirstName} onChange={(e) => setMotherFirstName(e.target.value)} className={inputCls} required />
              </div>
              <div>
                <label className={labelCls}>Surname <span className="text-red-500">*</span></label>
                <Input placeholder="Surname" value={motherSurname} onChange={(e) => setMotherSurname(e.target.value)} className={inputCls} required />
              </div>
              <div>
                <label className={labelCls}>Middle Name</label>
                <Input placeholder="Middle Name" value={motherMiddleName} onChange={(e) => setMotherMiddleName(e.target.value)} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>Town <span className="text-red-500">*</span></label>
                <Input placeholder="Town" value={motherTown} onChange={(e) => setMotherTown(e.target.value)} className={inputCls} required />
              </div>
              <div>
                <label className={labelCls}>State <span className="text-red-500">*</span></label>
                <Input placeholder="State" value={motherState} onChange={(e) => setMotherState(e.target.value)} className={inputCls} required />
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
            <span className="inline-flex items-center rounded bg-teal-100 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-teal-800">
              Passport Photograph
            </span>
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

        {/* Status alert */}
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
            ) : activeCost > 0 ? (
              <>
                Proceed to Payment ({formatMoney(activeCost)})
                <ArrowRight className="h-4 w-4" />
              </>
            ) : (
              <>
                Submit Data Correction
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </button>
        </div>
      </form>

      {/* Submitted History Queue */}
      <div className="rounded-2xl border border-black/10 bg-white shadow-xs overflow-hidden">
        <div className="flex items-center justify-between gap-3 px-4 py-3.5 border-b border-black/10">
          <div>
            <h3 className="text-sm font-bold text-gray-900">
              My Data Correction Requests
            </h3>
            <p className="text-[11px] text-gray-500">
              Real-time status stream from the Admin processing desk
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

        <div className="p-3 sm:p-4 space-y-2.5 bg-gray-50/50">
          {historyRows.length === 0 ? (
            <div className="py-8 text-center text-xs text-gray-400 italic">
              No data correction requests submitted yet.
            </div>
          ) : (
            historyRows.map((row) => {
              const sDef = getCorrectionSession(row.service_type);
              return (
                <div
                  key={row.id}
                  className="rounded-xl border border-gray-200 bg-white p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs"
                >
                  <div className="space-y-1 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-bold text-xs text-gray-900">
                        {row.query_value}
                      </span>
                      <span className="rounded-md bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-bold text-[#008751]">
                        {sDef.shortLabel}
                      </span>
                      {getCorrectionStatusBadge(row.status, row.refunded)}
                      <span className="flex items-center gap-1 text-[11px] text-gray-400">
                        <Clock className="h-3 w-3" />
                        {new Date(row.created_at).toLocaleString()}
                      </span>
                    </div>
                    <p className="text-xs text-gray-600 line-clamp-2">{row.reply}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDetailModal(row)}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#008751] hover:bg-[#007043] text-white px-4 py-2 text-xs font-bold shrink-0 cursor-pointer"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    View Reply
                  </button>
                </div>
              );
            })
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
                <h3 className="text-base font-bold text-gray-900">Correction Request Details</h3>
                <div className="text-[11px] font-mono text-gray-500">{detailModal.reference}</div>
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
    </ContentWidthContainer>
  );
}
