'use client';

import * as React from 'react';
import {
  ShieldCheck,
  FileX,
  Smartphone,
  Camera,
  UserCheck,
  Info,
  AlertTriangle,
  Send,
  RotateCcw,
  CheckCircle2,
  AlertCircle,
  Clock,
  BookOpen,
  RefreshCw,
  Search,
  Layers,
  Copy,
  Check,
  Sparkles,
  Landmark
} from 'lucide-react';
import Link from 'next/link';
import { useAppSelector, useAppDispatch } from '@/redux/hooks';
import { updateWalletBalance } from '@/redux/slices/authSlice';
import { Card } from '@/components/ui/atoms/Card';
import { Button } from '@/components/ui/atoms/Button';
import { Badge } from '@/components/ui/atoms/Badge';
import { Input } from '@/components/ui/atoms/Input';
import { ContentWidthContainer } from '@/components/ui/molecules/ContentWidthContainer';
import { formatMoney } from '@/helpers/format/formatMoney';
import { supabase } from '@/lib/supabase/client';
import { LiveStatusReportModal, LiveStatusReport } from '@/components/ui/molecules/LiveStatusReportModal';

export type ValidationType = 'no-record' | 'bank' | 'sim' | 'photo' | 'modification';

export function ValidationPage() {
  const dispatch = useAppDispatch();
  const currentUser = useAppSelector((state) => state.auth.currentUser);


  const [activeType, setActiveType] = React.useState<ValidationType>('no-record');
  const [ninNumber, setNinNumber] = React.useState('');
  const [refCode, setRefCode] = React.useState('');
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [isChecking, setIsChecking] = React.useState(false);
  const [checkingRef, setCheckingRef] = React.useState<string | null>(null);
  const [submitMessage, setSubmitMessage] = React.useState<{ type: 'success' | 'error'; text: string; ref?: string } | null>(null);
  const [copiedSingleRef, setCopiedSingleRef] = React.useState(false);
  const [statusResult, setStatusResult] = React.useState<{ ref: string; status: string; date?: string; note?: string } | null>(null);
  const [modalReport, setModalReport] = React.useState<LiveStatusReport | null>(null);
  const [isModalOpen, setIsModalOpen] = React.useState(false);
  const [historyRows, setHistoryRows] = React.useState<any[]>([]);

  // V2 Single Validation States
  const [ninNumberV2, setNinNumberV2] = React.useState('');
  const [isSubmittingV2, setIsSubmittingV2] = React.useState(false);
  const [submitMessageV2, setSubmitMessageV2] = React.useState<{
    type: 'success' | 'error';
    text: string;
    ref?: string;
    debited?: number;
  } | null>(null);
  const [copiedV2Ref, setCopiedV2Ref] = React.useState(false);
  const [isCheckingBatch, setIsCheckingBatch] = React.useState(false);

  const normalizedEmail = (currentUser?.email || '').toLowerCase().trim();
  const isAdmin = normalizedEmail === 'brinoekanem@gmail.com' || currentUser?.role === 'admin';
  const isAgent = !isAdmin && currentUser?.role === 'agent';
  const valPrice = isAdmin ? 750 : (isAgent ? 1000 : 1500);
  const priceDisplay = formatMoney(valPrice);

  const validationOptions = [
    {
      id: 'no-record' as const,
      title: 'No record found',
      label: 'No Record Found',
      desc: 'Resolve no-record lookup errors',
      icon: <FileX className="h-5 w-5 text-[#f57c00]" />,
      bg: 'bg-[#fff3e0]',
    },
    {
      id: 'bank' as const,
      title: 'Bank validation',
      label: 'Bank Validation',
      desc: 'Resolve bank & BVN NIN linkage errors',
      icon: <Landmark className="h-5 w-5 text-[#1565c0]" />,
      bg: 'bg-[#e3f2fd]',
    },
    {
      id: 'sim' as const,
      title: 'SIM Registration',
      label: 'SIM Registration',
      desc: 'Fix SIM-NIN linkage issues',
      icon: <Smartphone className="h-5 w-5 text-[#00897b]" />,
      bg: 'bg-[#e0f7f4]',
    },
    {
      id: 'photo' as const,
      title: 'Photograph error',
      label: 'Photograph Error',
      desc: 'Correct NIN photograph issues',
      icon: <Camera className="h-5 w-5 text-[#c2185b]" />,
      bg: 'bg-[#fce4ec]',
    },
    {
      id: 'modification' as const,
      title: 'Modification validation',
      label: 'Modification Validation',
      desc: 'Validate NIN demographic modifications',
      icon: <UserCheck className="h-5 w-5 text-[#283593]" />,
      bg: 'bg-[#e8eaf6]',
    },
  ];

  const activeOption = validationOptions.find((o) => o.id === activeType) || validationOptions[0];

  // Load history
  const loadValidationHistory = React.useCallback(async () => {
    if (!currentUser?.id && !currentUser?.email) return;
    try {
      let query = supabase
        .from('verification_history')
        .select('*')
        .ilike('service_type', '%validation%')
        .order('created_at', { ascending: false })
        .limit(25);

      if (!isAdmin) {
        if (currentUser?.id && currentUser?.email) {
          query = query.or(`user_id.eq.${currentUser.id},user_email.eq.${currentUser.email}`);
        } else if (currentUser?.id) {
          query = query.eq('user_id', currentUser.id);
        } else if (currentUser?.email) {
          query = query.eq('user_email', currentUser.email);
        }
      }
      const { data } = await query;
      let rows = data || [];
      if (!isAdmin) {
        rows = rows.filter((r: any) =>
          (currentUser?.id && r.user_id === currentUser.id) ||
          (currentUser?.email && (r.user_email || '').toLowerCase().trim() === (currentUser.email || '').toLowerCase().trim())
        );
      }
      setHistoryRows(rows);
    } catch (e) {
      console.warn('Validation history load error:', e);
    }
  }, [currentUser?.id, currentUser?.email, isAdmin]);

  React.useEffect(() => {
    loadValidationHistory();
  }, [loadValidationHistory]);

  const handleSubmitValidation = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitMessage(null);

    const cleanNin = ninNumber.replace(/\D/g, '').trim();
    if (!cleanNin || cleanNin.length !== 11 || !/^\d{11}$/.test(cleanNin)) {
      setSubmitMessage({ type: 'error', text: 'Please enter a valid 11-digit NIN Number.' });
      return;
    }

    const balance = currentUser?.wallet_balance || 0;
    if (balance < valPrice) {
      setSubmitMessage({
        type: 'error',
        text: `Insufficient wallet balance (${formatMoney(balance)}). Validation requires ${priceDisplay}. Please fund your wallet.`,
      });
      return;
    }

    setIsSubmitting(true);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const token = session?.access_token;

      const resp = await fetch('/api/validation', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          nin: cleanNin,
          validation_type: activeOption.title,
        }),
      });

      const result = await resp.json();

      if (result.success) {
        if (result.new_balance !== undefined) {
          dispatch(updateWalletBalance(result.new_balance));
        }

        setSubmitMessage({
          type: 'success',
          text: `Validation request submitted successfully to NIMC Gateway! Reference: ${result.reference}. Progress: Pending NIMC Processing.`,
          ref: result.reference,
        });
        setRefCode(result.reference || '');
        setNinNumber('');
        loadValidationHistory();
      } else {
        setSubmitMessage({
          type: 'error',
          text: result.error || 'Validation request was rejected by provider gateway.',
        });
      }
    } catch (err: any) {
      setSubmitMessage({ type: 'error', text: err.message || 'Validation request failed to submit.' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCheckStatus = async (e?: React.FormEvent, targetRef?: string) => {
    if (e) e.preventDefault();
    const cleanRef = (targetRef || refCode).trim();
    if (!cleanRef) return;

    setIsChecking(true);
    setCheckingRef(cleanRef);
    setStatusResult(null);

    // Open modal in loading state right away
    setModalReport({
      trackingId: cleanRef,
      serviceType: 'NIN Validation',
      status: 'processing',
      reply: 'Connecting to NIMC verification server...',
      checkedAt: new Date().toLocaleTimeString(),
    });
    setIsModalOpen(true);

    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const token = session?.access_token;

      const resp = await fetch('/api/validation-status', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ reference: cleanRef }),
      });

      const data = await resp.json();

      if (data.refund?.new_balance !== undefined) {
        dispatch(updateWalletBalance(data.refund.new_balance));
      }

      const repStatus = (data.status || (data.success ? 'completed' : 'pending')).toUpperCase();
      const repReply = data.reply || (data.success ? 'Validation completed successfully.' : 'Validation request is currently being processed by NIMC gateway agents.');

      setStatusResult({
        ref: data.reference || cleanRef,
        status: repStatus,
        date: new Date().toLocaleTimeString(),
        note: repReply,
      });

      setModalReport({
        trackingId: cleanRef,
        reference: data.reference || cleanRef,
        serviceType: 'NIN Validation',
        status: data.status || (data.success ? 'completed' : 'pending'),
        reply: repReply,
        refund: data.refund || null,
        data: data.data || null,
        checkedAt: new Date().toLocaleTimeString(),
      });

      loadValidationHistory();
    } catch (err: any) {
      const errMsg = err.message || 'Unable to check status at this time. Please retry shortly.';
      setStatusResult({
        ref: cleanRef,
        status: 'ERROR',
        note: errMsg,
      });
      setModalReport({
        trackingId: cleanRef,
        serviceType: 'NIN Validation',
        status: 'failed',
        reply: errMsg,
        checkedAt: new Date().toLocaleTimeString(),
      });
    } finally {
      setIsChecking(false);
      setCheckingRef(null);
    }
  };

  const handleSubmitValidationV2 = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitMessageV2(null);

    const cleanNin = ninNumberV2.replace(/\D/g, '').trim();
    if (!cleanNin || cleanNin.length !== 11 || !/^\d{11}$/.test(cleanNin)) {
      setSubmitMessageV2({ type: 'error', text: 'Please enter a valid 11-digit NIN Number for Validation V2.' });
      return;
    }

    const balance = currentUser?.wallet_balance || 0;
    if (balance < valPrice) {
      setSubmitMessageV2({
        type: 'error',
        text: `Insufficient wallet balance (${formatMoney(balance)}). Validation V2 requires ${priceDisplay}. Please fund your wallet.`,
      });
      return;
    }

    setIsSubmittingV2(true);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const token = session?.access_token;

      const resp = await fetch('/api/validation/v2', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          nin: cleanNin,
          validation_type: activeOption.title,
        }),
      });

      const result = await resp.json();

      if (result.success) {
        if (result.new_balance !== undefined) {
          dispatch(updateWalletBalance(result.new_balance));
        }

        const finalRef = result.reference || result.batch_id || '';
        setSubmitMessageV2({
          type: 'success',
          text: result.message || `Validation V2 request submitted successfully to NIMC Gateway! Reference: ${finalRef}.`,
          ref: finalRef,
          debited: result.total_debited || valPrice,
        });
        setNinNumberV2('');
        loadValidationHistory();
      } else {
        setSubmitMessageV2({
          type: 'error',
          text: result.error || 'Validation V2 request was rejected by provider gateway.',
        });
      }
    } catch (err: any) {
      setSubmitMessageV2({ type: 'error', text: err.message || 'Validation V2 request failed to submit.' });
    } finally {
      setIsSubmittingV2(false);
    }
  };

  const handleCheckBatchStatus = async (e?: React.FormEvent, targetRef?: string) => {
    if (e) e.preventDefault();
    const cleanRef = String(targetRef || submitMessageV2?.ref || '').trim();
    if (!cleanRef) return;

    setIsCheckingBatch(true);

    setModalReport({
      trackingId: cleanRef,
      reference: cleanRef,
      serviceType: 'NIN Validation (V2)',
      status: 'processing',
      reply: 'Connecting to NIMC verification server for V2 status report...',
      checkedAt: new Date().toLocaleTimeString(),
    });
    setIsModalOpen(true);

    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const token = session?.access_token;

      const resp = await fetch('/api/validation/v2-status', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ batch_id: cleanRef, reference: cleanRef }),
      });

      const data = await resp.json();

      setModalReport({
        trackingId: cleanRef,
        reference: data.reference || cleanRef,
        serviceType: 'NIN Validation (V2)',
        status: data.status || (data.success ? 'completed' : 'pending'),
        reply: data.reply || (data.success ? 'Validation completed successfully.' : 'Validation request is currently being processed by NIMC gateway agents.'),
        data: data.data || null,
        checkedAt: new Date().toLocaleTimeString(),
      });

      loadValidationHistory();
    } catch (err: any) {
      const errMsg = err.message || 'Unable to check status at this time. Please retry shortly.';
      setModalReport({
        trackingId: cleanRef,
        serviceType: 'NIN Validation (V2)',
        status: 'failed',
        reply: errMsg,
        checkedAt: new Date().toLocaleTimeString(),
      });
    } finally {
      setIsCheckingBatch(false);
    }
  };

  const getProgressBadge = (status?: string, createdAt?: string) => {
    const s = String(status || '').toLowerCase();
    let isFresh = false;
    if (createdAt) {
      const ageMinutes = (Date.now() - new Date(createdAt).getTime()) / (1000 * 60);
      if (ageMinutes < 5) {
        isFresh = true;
      }
    }

    if ((s.includes('pending') || s.includes('submit')) && isFresh) {
      return (
        <span className="inline-flex items-center gap-1.5 rounded-md bg-amber-100 px-2.5 py-1 text-[11px] font-bold text-amber-800 border border-amber-300">
          <Clock className="h-3 w-3" /> PENDING
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 rounded-md bg-sky-100 px-2.5 py-1 text-[11px] font-bold text-sky-800 border border-sky-300">
        <RefreshCw className="h-3 w-3 animate-spin" /> PROCESSING
      </span>
    );
  };

  return (
    <ContentWidthContainer variant="wide" className="space-y-6">
      {/* ── 1. Page Header ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
        <div className="flex items-center gap-3 sm:gap-4">
          <div className="flex h-11 w-11 sm:h-13 sm:w-13 items-center justify-center rounded-xl sm:rounded-2xl bg-gradient-to-br from-[#1a7a4a] to-[#0d4f2f] text-white shadow-sm shrink-0">
            <ShieldCheck className="h-6 w-6 sm:h-7 sm:w-7" />
          </div>
          <div>
            <div className="flex items-center flex-wrap gap-2">
              <h2 className="text-xl sm:text-2xl font-black tracking-tight text-foreground">
                NIN Validation Services
              </h2>
              {isAdmin ? (
                <Badge className="bg-blue-100 text-blue-800 border-blue-200 text-xs font-bold">
                  Admin Source Cost (₦750)
                </Badge>
              ) : isAgent ? (
                <Badge className="bg-emerald-100 text-emerald-800 border-emerald-200 text-xs font-bold">
                  Agent Rate (₦1,000)
                </Badge>
              ) : null}
            </div>
            <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
              Submit your NIN for validation &amp; check processing status | Fee:{' '}
              <strong className="text-[#008751] font-extrabold">{priceDisplay}</strong>
            </p>
          </div>
        </div>

        <Link
          href="/dashboard"
          className="inline-flex items-center gap-1.5 self-start sm:self-auto rounded-lg border border-border bg-card px-3 py-1.5 text-xs sm:text-sm font-semibold text-foreground hover:bg-muted transition-colors shadow-2xs"
        >
          <RotateCcw className="h-3.5 w-3.5" /> Back to Dashboard
        </Link>
      </div>

      {/* ── 2. Validation Sub-service Options ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-2.5 sm:gap-4">
        {validationOptions.map((opt) => {
          const isSelected = activeType === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => {
                setActiveType(opt.id);
                setSubmitMessage(null);
                setSubmitMessageV2(null);
              }}
              className={`text-left rounded-xl sm:rounded-2xl bg-card p-3 sm:p-4 border-2 transition-all duration-200 cursor-pointer shadow-xs hover:-translate-y-0.5 hover:shadow-md flex sm:flex-col items-center sm:items-start gap-3 sm:gap-0 ${
                isSelected
                  ? 'border-[#008751] ring-2 ring-[#008751]/20 bg-[#008751]/5'
                  : 'border-border hover:border-gray-300'
              }`}
            >
              <div className={`flex h-10 w-10 sm:h-11 sm:w-11 shrink-0 items-center justify-center rounded-lg sm:rounded-xl ${opt.bg} sm:mb-3 shadow-2xs`}>
                {opt.icon}
              </div>
              <div className="flex-1 min-w-0">
                <div className="font-bold text-foreground text-xs sm:text-sm sm:mb-0.5 truncate sm:whitespace-normal">
                  {opt.label}
                </div>
                <div className="text-[11px] sm:text-xs text-muted-foreground line-clamp-1 sm:line-clamp-none">
                  {opt.desc}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* ── 3. The 2 Submission Endpoint Boxes ── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6 items-start">
        {/* Box 1: Single NIN Validation (V1) Submission Card */}
        <Card className="p-4 sm:p-6 rounded-2xl border border-border shadow-xs space-y-4">
          <div className="pb-3 border-b border-border flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="h-9 w-9 rounded-xl bg-emerald-50 text-[#008751] flex items-center justify-center font-bold">
                <UserCheck className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-foreground">
                  Single NIN Validation (V1)
                </h3>
                <p className="text-[11px] text-muted-foreground">
                  Submitting for: <strong className="text-foreground">{activeOption.label}</strong>
                </p>
              </div>
            </div>
            <Badge variant="secondary" className="font-bold text-xs text-[#008751]">
              Fee: {priceDisplay}
            </Badge>
          </div>

          {submitMessage && (
            <div
              className={`flex items-start gap-2.5 rounded-xl border p-3.5 text-xs sm:text-sm font-semibold leading-relaxed ${
                submitMessage.type === 'success'
                  ? 'border-green-200 bg-green-50 text-green-900'
                  : 'border-red-200 bg-red-50 text-red-600'
              }`}
            >
              {submitMessage.type === 'success' ? (
                <CheckCircle2 className="h-5 w-5 shrink-0 text-green-600 mt-0.5" />
              ) : (
                <AlertCircle className="h-5 w-5 shrink-0 text-red-600 mt-0.5" />
              )}
              <div className="flex-1 min-w-0 space-y-1">
                <div>{submitMessage.text}</div>
                {submitMessage.ref && (
                  <div className="flex items-center justify-between flex-wrap gap-2 pt-1 border-t border-green-200 text-xs">
                    <span className="font-mono font-bold text-green-950">
                      Ref: {submitMessage.ref}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        if (submitMessage.ref) {
                          navigator.clipboard.writeText(submitMessage.ref);
                          setCopiedSingleRef(true);
                          setTimeout(() => setCopiedSingleRef(false), 2000);
                        }
                      }}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-green-200 text-green-900 font-mono text-[11px] hover:bg-green-300 transition-colors cursor-pointer"
                    >
                      {copiedSingleRef ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                      {copiedSingleRef ? 'Copied' : 'Copy Reference'}
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          <form onSubmit={handleSubmitValidation} className="space-y-4">
            <div>
              <label className="text-xs font-semibold text-foreground block mb-1.5">
                11-Digit National Identity Number (NIN) <span className="text-red-500">*</span>
              </label>
              <Input
                value={ninNumber}
                onChange={(e) => setNinNumber(e.target.value.replace(/\D/g, '').slice(0, 11))}
                placeholder="e.g. 12345678901 (11 digits)"
                maxLength={11}
                inputMode="numeric"
                disabled={isSubmitting}
                className="h-11 font-mono text-sm"
                required
              />
              <p className="text-[11px] text-muted-foreground mt-1">
                Enter your exact 11-digit NIN. Request is submitted directly to the NIMC gateway.
              </p>
            </div>

            <div className="rounded-xl border border-border bg-muted/40 p-3 space-y-1.5 text-xs">
              <div className="flex items-center justify-between text-muted-foreground">
                <span>Selected Service:</span>
                <span className="font-bold text-foreground">{activeOption.label}</span>
              </div>
              <div className="flex items-center justify-between text-muted-foreground">
                <span>Fixed Processing Fee:</span>
                <span className="font-bold text-[#008751]">{priceDisplay}</span>
              </div>
            </div>

            <Button
              type="submit"
              variant="default"
              disabled={isSubmitting || ninNumber.length !== 11}
              isLoading={isSubmitting}
              className="w-full h-11 font-bold text-sm bg-[#008751] hover:bg-[#007043]"
            >
              {isSubmitting ? 'Submitting Single Request...' : `Submit Single Validation (${priceDisplay})`}
            </Button>
          </form>
        </Card>

        {/* Box 2: Single NIN Validation (V2) Submission Card */}
        <Card className="p-4 sm:p-6 rounded-2xl border border-border shadow-xs space-y-4">
          <div className="pb-3 border-b border-border flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="h-9 w-9 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center font-black text-xs">
                V2
              </div>
              <div>
                <h3 className="text-base font-bold text-foreground flex items-center gap-1.5">
                  NIN Validation (V2)
                  <Badge className="bg-amber-400 text-amber-950 border-amber-300 text-[10px] font-black uppercase">
                    NEW
                  </Badge>
                </h3>
                <p className="text-[11px] text-muted-foreground">
                  Submitting for: <strong className="text-foreground">{activeOption.label}</strong>
                </p>
              </div>
            </div>
            <Badge variant="secondary" className="font-bold text-xs text-[#008751]">
              Fee: {priceDisplay}
            </Badge>
          </div>

          {submitMessageV2 && (
            <div
              className={`flex items-start gap-2.5 rounded-xl border p-3.5 text-xs sm:text-sm font-semibold leading-relaxed ${
                submitMessageV2.type === 'success'
                  ? 'border-green-200 bg-green-50 text-green-900'
                  : 'border-red-200 bg-red-50 text-red-600'
              }`}
            >
              {submitMessageV2.type === 'success' ? (
                <CheckCircle2 className="h-5 w-5 shrink-0 text-green-600 mt-0.5" />
              ) : (
                <AlertCircle className="h-5 w-5 shrink-0 text-red-600 mt-0.5" />
              )}
              <div className="space-y-1 flex-1 min-w-0">
                <div className="font-bold">{submitMessageV2.text}</div>
                {submitMessageV2.ref && (
                  <div className="flex items-center justify-between flex-wrap gap-2 pt-1 border-t border-green-200 text-xs">
                    <div>
                      Reference: <strong className="font-mono">{submitMessageV2.ref}</strong>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (submitMessageV2.ref) {
                          navigator.clipboard.writeText(submitMessageV2.ref);
                          setCopiedV2Ref(true);
                          setTimeout(() => setCopiedV2Ref(false), 2000);
                        }
                      }}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-green-200 text-green-900 font-mono text-[11px] hover:bg-green-300 transition-colors cursor-pointer"
                    >
                      {copiedV2Ref ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                      {copiedV2Ref ? 'Copied' : 'Copy Reference'}
                    </button>
                  </div>
                )}
                {submitMessageV2.debited !== undefined && (
                  <div className="text-[11px] text-green-800">
                    Charged: <strong>{formatMoney(submitMessageV2.debited)}</strong> (Charged strictly on acceptance)
                  </div>
                )}
              </div>
            </div>
          )}

          <form onSubmit={handleSubmitValidationV2} className="space-y-4">
            <div>
              <label className="text-xs font-semibold text-foreground block mb-1.5">
                11-Digit National Identity Number (NIN) <span className="text-red-500">*</span>
              </label>
              <Input
                value={ninNumberV2}
                onChange={(e) => setNinNumberV2(e.target.value.replace(/\D/g, '').slice(0, 11))}
                placeholder="e.g. 12345678901 (11 digits)"
                maxLength={11}
                inputMode="numeric"
                disabled={isSubmittingV2}
                className="h-11 font-mono text-sm"
                required
              />
              <p className="text-[11px] text-muted-foreground mt-1">
                Enter your exact 11-digit NIN. Request is submitted directly to the V2 gateway (charged upon acceptance).
              </p>
            </div>

            <div className="rounded-xl border border-border bg-muted/40 p-3 space-y-1.5 text-xs">
              <div className="flex items-center justify-between text-muted-foreground">
                <span>Selected Service:</span>
                <span className="font-bold text-foreground">{activeOption.label}</span>
              </div>
              <div className="flex items-center justify-between text-muted-foreground">
                <span>Fixed Processing Fee:</span>
                <span className="font-bold text-[#008751]">{priceDisplay}</span>
              </div>
            </div>

            <Button
              type="submit"
              variant="default"
              disabled={isSubmittingV2 || ninNumberV2.length !== 11}
              isLoading={isSubmittingV2}
              className="w-full h-11 font-bold text-sm bg-[#008751] hover:bg-[#007043]"
            >
              {isSubmittingV2 ? 'Submitting V2 Request...' : `Submit Validation V2 (${priceDisplay})`}
            </Button>
          </form>
        </Card>
      </div>

      {/* ── 4. Notice Banners ── */}
      <div className="space-y-2.5">
        <div className="flex items-start gap-2.5 rounded-xl bg-sky-50 border border-sky-200 p-3 sm:p-3.5 text-xs text-sky-900">
          <Info className="h-4 w-4 text-sky-600 shrink-0 mt-0.5" />
          <div>
            <strong>Processing Timeline:</strong> NIN Validation requests are processed through NIMC backend channels within <strong>2–3 business days</strong>.
          </div>
        </div>

        <div className="flex items-start gap-2.5 rounded-xl bg-rose-50 border border-rose-200 p-3 sm:p-3.5 text-xs text-rose-900 leading-relaxed">
          <AlertTriangle className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" />
          <div>
            <strong>Please note:</strong> NIN validation fees are non-refundable upon provider acceptance. Please ensure the NIN submitted is accurate.
          </div>
        </div>
      </div>

      {/* ── 5. Validation History & Real-Time Progress Tracker Table ── */}
      <div className="rounded-2xl border border-border bg-card shadow-xs overflow-hidden mt-6">
        <div className="p-4 sm:p-5 border-b border-border flex items-center justify-between flex-wrap gap-2">
          <div>
            <h3 className="text-base font-bold text-foreground flex items-center gap-2">
              <Clock className="h-4 w-4 text-[#008751]" /> Validation Requests History
            </h3>
            <p className="text-xs text-muted-foreground mt-0.5">
              Status tracking for all submitted NIN validation records.
            </p>
          </div>
          <Badge variant="outline" className="text-xs font-bold text-muted-foreground">
            {historyRows.length} requests logged
          </Badge>
        </div>

        <div className="overflow-x-auto -webkit-overflow-scrolling-touch">
          {historyRows.length === 0 ? (
            <div className="p-8 text-center text-xs text-muted-foreground italic">
              No validation requests logged yet.
            </div>
          ) : (
            <table className="w-full min-w-[650px] text-left text-xs">
              <thead className="bg-muted/50 text-muted-foreground font-bold border-b border-border uppercase tracking-wider text-[10px]">
                <tr>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Reference</th>
                  <th className="px-4 py-3">NIN</th>
                  <th className="px-4 py-3">Validation Type</th>
                  <th className="px-4 py-3">Progress / Status</th>
                  <th className="px-4 py-3">Latest Response / Reply</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {historyRows.map((row) => (
                  <tr key={row.id} className="hover:bg-muted/30 transition-colors">
                    <td className="px-4 py-3 whitespace-nowrap text-muted-foreground">
                      {new Date(row.created_at).toLocaleDateString()}
                    </td>
                    <td className="px-4 py-3 font-mono font-bold text-foreground">
                      {row.reference || '—'}
                    </td>
                    <td className="px-4 py-3 font-mono font-semibold text-foreground">
                      {row.query_value || '—'}
                    </td>
                    <td className="px-4 py-3 font-medium uppercase text-foreground">
                      {row.service_type === 'validation_v2' ? (
                        <span className="inline-flex items-center gap-1 font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200 text-[10px]">
                          <Layers className="h-3 w-3" /> V2 BATCH VALIDATION
                        </span>
                      ) : (
                        (row.service_type || '').replace('validation_', '').replace(/_/g, ' ')
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {getProgressBadge(row.status, row.created_at)}
                    </td>
                    <td className="px-4 py-3 text-muted-foreground max-w-xs truncate" title={row.reply || ''}>
                      {row.reply || 'Pending processing'}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={checkingRef === row.reference || isChecking || isCheckingBatch}
                        onClick={() => {
                          if (row.service_type === 'validation_v2') {
                            handleCheckBatchStatus(undefined, row.reference);
                          } else {
                            handleCheckStatus(undefined, row.reference);
                          }
                        }}
                        className="h-7 px-2.5 text-[11px] font-bold border-gray-300 text-gray-700 hover:bg-gray-100 hover:text-foreground inline-flex items-center gap-1 cursor-pointer"
                      >
                        <RefreshCw className={`h-3 w-3 ${checkingRef === row.reference ? 'animate-spin' : ''}`} />
                        Check Status
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* ── Live Status Report Modal ── */}
      <LiveStatusReportModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        isLoading={isChecking && !modalReport?.reply}
        report={modalReport}
        onRefresh={() => modalReport && handleCheckStatus(undefined, modalReport.trackingId)}
      />
    </ContentWidthContainer>
  );
}
