'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  PenTool,
  ArrowLeft,
  Clock,
  AlertCircle,
  Send,
  RotateCcw,
  CheckCircle2,
  Download,
  CreditCard,
  FileText,
  Printer,
  FileCheck,
  Loader2,
  RefreshCw,
  Zap,
  ArrowRight,
} from 'lucide-react';
import { useAppSelector, useAppDispatch } from '@/redux/hooks';
import { updateWalletBalance } from '@/redux/slices/authSlice';
import { formatMoney } from '@/helpers/format/formatMoney';
import { supabase } from '@/lib/supabase/client';
import { LiveStatusReportModal, LiveStatusReport } from '@/components/ui/molecules/LiveStatusReportModal';
import { PersonalizationSlipCards } from './PersonalizationSlipCards';
import { downloadSlipDirectly } from '@/lib/downloadSlipPdf';
import { generateClientSideSlipPdf, extractCitizenDetails, getSelectedSlipType } from '@/lib/clientSlipGenerator';

export function PersonalizationPage() {
  const dispatch = useAppDispatch();
  const currentUser = useAppSelector((state) => state.auth.currentUser);

  // Submit form state
  const [trackingId, setTrackingId] = React.useState('');
  const [slipType, setSlipType] = React.useState('premium');
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [submitSuccess, setSubmitSuccess] = React.useState<{
    tracking_id: string;
    category?: string;
    slip_type?: string;
    provider_message?: string;
  } | null>(null);
  const [submitError, setSubmitError] = React.useState<string | null>(null);

  // Check status state
  const [checkTrackingId, setCheckTrackingId] = React.useState('');
  const [isChecking, setIsChecking] = React.useState(false);
  const [statusResult, setStatusResult] = React.useState<{
    success: boolean;
    status: string;
    message?: string;
    download_url?: string;
    personalized?: boolean;
    tracking_id?: string;
    data?: {
      firstName?: string;
      lastName?: string;
      idNumber?: string;
      dateOfBirth?: string;
      [key: string]: any;
    };
    [key: string]: any;
  } | null>(null);
  const [checkError, setCheckError] = React.useState<string | null>(null);
  const [isDownloadingDirect, setIsDownloadingDirect] = React.useState<string | null>(null);
  const [modalReport, setModalReport] = React.useState<LiveStatusReport | null>(null);
  const [isModalOpen, setIsModalOpen] = React.useState(false);

  // History table state
  const [historyRows, setHistoryRows] = React.useState<any[]>([]);
  const [checkingRef, setCheckingRef] = React.useState<string | null>(null);

  if (!currentUser) return null;

  // Role-based personalization pricing: Admin ₦150, Agent ₦300, Operator ₦1,000
  const normalizedEmail = (currentUser?.email || '').toLowerCase().trim();
  const isAdmin = normalizedEmail === 'brinoekanem@gmail.com' || currentUser?.role === 'admin';
  const isAgent = !isAdmin && currentUser?.role === 'agent';
  const personalizationCost = isAdmin ? 150 : (isAgent ? 300 : 1000);

  // Load personalization history from Supabase via server API first (full admin visibility), with client fallback
  const loadHistory = React.useCallback(async () => {
    try {
      if (!currentUser?.id && !currentUser?.email) {
        setHistoryRows([]);
        return [];
      }

      let rows: any[] = [];
      let apiSucceeded = false;

      // 1. Primary: Fetch via /api/personalization-history/ (uses service role key on server so admins see all users cleanly)
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();
        const token = session?.access_token;
        const res = await fetch('/api/personalization-history/', {
          cache: 'no-store',
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        if (res.ok) {
          const json = await res.json();
          if (json.success && Array.isArray(json.rows)) {
            rows = json.rows;
            apiSucceeded = true;
          }
        }
      } catch (apiErr) {
        console.warn('API history primary fetch error:', apiErr);
      }

      // 2. Fallback: Direct client-side Supabase query if API route did not succeed
      if (!apiSucceeded) {
        let query = supabase
          .from('verification_history')
          .select('*')
          .ilike('service_type', '%personalization%')
          .order('created_at', { ascending: false })
          .limit(50);

        if (!isAdmin) {
          if (currentUser?.id && currentUser?.email) {
            query = query.or(`user_id.eq.${currentUser.id},user_email.eq.${currentUser.email}`);
          } else if (currentUser?.id) {
            query = query.eq('user_id', currentUser.id);
          } else if (currentUser?.email) {
            query = query.eq('user_email', currentUser.email);
          }
        }

        const { data, error } = await query;
        if (!error && Array.isArray(data)) {
          rows = data;
        }
      }

      // Enforce strict client-side isolation: clients must only see their own jobs
      if (!isAdmin) {
        rows = rows.filter((r: any) =>
          (currentUser?.id && r.user_id === currentUser.id) ||
          (currentUser?.email && (r.user_email || '').toLowerCase().trim() === (currentUser.email || '').toLowerCase().trim())
        );
      }

      setHistoryRows(rows);
      return rows;
    } catch (e) {
      console.warn('Personalization history load error:', e);
      return [];
    }
  }, [currentUser?.id, currentUser?.email, isAdmin]);

  // Check status for a single tracking ID via live NIMC gateway
  const handleRowStatusCheck = async (tid: string) => {
    if (!tid) return;
    setCheckingRef(tid);

    // Open modal in loading state right away so user sees live connection
    setModalReport({
      trackingId: tid,
      serviceType: 'NIN Personalization',
      status: 'processing',
      reply: 'Connecting live to NIMC verification server...',
      checkedAt: new Date().toLocaleTimeString(),
    });
    setIsModalOpen(true);
    setIsChecking(true);

    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const token = session?.access_token;

      const resp = await fetch('/api/personalization-status', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ tracking_id: tid }),
      });

      const data = await resp.json();
      setStatusResult(data);

      setModalReport({
        trackingId: tid,
        reference: data.reference || tid,
        serviceType: 'NIN Personalization',
        status: data.status || (data.success ? 'completed' : 'pending'),
        reply: data.reply || data.message || 'Status retrieved successfully.',
        downloadUrl: data.download_url || data.pdf_url || null,
        data: data.data || null,
        checkedAt: new Date().toLocaleTimeString(),
      });

      await loadHistory();
    } catch (err: any) {
      setModalReport({
        trackingId: tid,
        serviceType: 'NIN Personalization',
        status: 'failed',
        reply: err.message || 'Unable to check status at this time.',
        checkedAt: new Date().toLocaleTimeString(),
      });
    } finally {
      setCheckingRef(null);
      setIsChecking(false);
    }
  };

  // Load history on mount + stream live INSERT/UPDATE/DELETE changes from Supabase Realtime + periodic history sync
  React.useEffect(() => {
    loadHistory();

    if (!currentUser?.id && !currentUser?.email) return;

    const channel = supabase
      .channel(`personalization-live-${currentUser.id || normalizedEmail}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'verification_history',
        },
        (payload: any) => {
          if (payload?.eventType === 'DELETE' && payload?.old?.id) {
            setHistoryRows((prev) => prev.filter((r) => r.id !== payload.old.id));
            return;
          }

          const record = payload?.new;
          if (!record || !record.id) return;
          const svc = String(record.service_type || '').toLowerCase();
          if (!svc.includes('personalization')) return;

          const belongsToUser =
            isAdmin ||
            (currentUser?.id && record.user_id === currentUser.id) ||
            (normalizedEmail &&
              String(record.user_email || '').toLowerCase().trim() === normalizedEmail);
          if (!belongsToUser) return;

          setHistoryRows((prev) => {
            const idx = prev.findIndex((r) => r.id === record.id);
            if (idx >= 0) {
              const next = [...prev];
              next[idx] = { ...next[idx], ...record };
              return next;
            }
            return [record, ...prev];
          });
        }
      )
      .subscribe();

    const syncInterval = setInterval(() => {
      loadHistory();
    }, 10000);

    return () => {
      clearInterval(syncInterval);
      supabase.removeChannel(channel);
    };
  }, [currentUser?.id, normalizedEmail, isAdmin, loadHistory]);

  const handleSubmitPersonalization = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTracking = trackingId.replace(/[^A-Za-z0-9]/g, '').trim().toUpperCase();
    if (!cleanTracking || cleanTracking.length < 5) {
      setSubmitError('Please enter a valid 15-character NIMC Tracking ID.');
      return;
    }

    setIsSubmitting(true);
    setSubmitError(null);
    setSubmitSuccess(null);

    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const authHeaders: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (session?.access_token) {
        authHeaders['Authorization'] = `Bearer ${session.access_token}`;
      }

      const resp = await fetch('/api/personalization', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          tracking_id: cleanTracking,
          slip_type: slipType,
        }),
      });

      const data = await resp.json();

      if (data.success) {
        setSubmitSuccess({
          tracking_id: data.tracking_id || cleanTracking,
          category: data.category || 'Adult',
          slip_type: data.slip_type || slipType,
          provider_message:
            data.provider_message ||
            'Personalization request successfully received and queued.',
        });
        setCheckTrackingId(cleanTracking);
        setTrackingId('');
        loadHistory();

        if (data.new_balance !== undefined) {
          dispatch(updateWalletBalance(data.new_balance));
        }
      } else {
        setSubmitError(data.error || 'Failed to submit personalization request.');
      }
    } catch (err: any) {
      setSubmitError(
        err.message || 'Network error submitting personalization request.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };


  const handleDownloadCardSlip = async (type: 'PREMIUM' | 'STANDARD' | 'REGULAR') => {
    if (!statusResult) return;
    setIsDownloadingDirect(type);
    const rawTracking = (checkTrackingId || statusResult.tracking_id || '').trim().toUpperCase();
    const tracking = (rawTracking || 'slip').replace(/[^a-zA-Z0-9]/g, '_');
    let mergedStatusResult = statusResult;
    let cData = mergedStatusResult.data || {};

    // Ensure passport photo and download_url are present before rendering slip
    if (rawTracking && !cData.photo && !mergedStatusResult.download_url) {
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();
        const token = session?.access_token;
        const stResp = await fetch('/api/personalization-status', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({ tracking_id: rawTracking }),
        });
        if (stResp.ok) {
          const fresh = await stResp.json();
          if (fresh?.data?.photo || fresh?.download_url) {
            mergedStatusResult = fresh;
            cData = fresh.data || {};
            setStatusResult(fresh);
          }
        }
      } catch {}
    }

    const details = extractCitizenDetails({ ...mergedStatusResult, ...cData, tracking_id: tracking });
    const surname = (details.lastName || '').trim().replace(/[^a-zA-Z0-9]/g, '_');
    const firstname = (details.firstName || '').trim().replace(/[^a-zA-Z0-9]/g, '_');
    const namePrefix = [surname, firstname].filter(Boolean).join('_') || 'Citizen';
    const fileName = `${namePrefix}_${type}_Slip_${tracking}.pdf`;
    const rawDl = mergedStatusResult.download_url || mergedStatusResult.pdf_url || cData.download_url || null;
    const proxiedUrl = rawDl
      ? rawDl.startsWith('/api/download-pdf')
        ? `${rawDl}${rawDl.includes('tracking_id=') ? '' : `&tracking_id=${encodeURIComponent(tracking)}`}&filename=${encodeURIComponent(fileName)}`
        : `/api/download-pdf?url=${encodeURIComponent(rawDl)}&tracking_id=${encodeURIComponent(tracking)}&filename=${encodeURIComponent(fileName)}`
      : undefined;
    try {
      await downloadSlipDirectly({
        downloadUrl: proxiedUrl,
        fileName,
        trackingId: tracking,
        citizenData: { ...mergedStatusResult, ...cData, tracking_id: tracking },
        slipType: type,
      });
    } catch (e: any) {
      console.warn('Direct slip download failed:', e);
    } finally {
      setIsDownloadingDirect(null);
    }
  };

  const handleCheckStatus = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTracking = checkTrackingId.replace(/[^A-Za-z0-9]/g, '').trim().toUpperCase();
    if (!cleanTracking) {
      setCheckError('Please enter a Tracking ID to check status.');
      return;
    }

    setIsChecking(true);
    setCheckError(null);
    setStatusResult(null);

    // Open modal in loading state right away
    setModalReport({
      trackingId: cleanTracking,
      serviceType: 'NIN Personalization',
      status: 'processing',
      reply: 'Connecting live to NIMC verification server...',
      checkedAt: new Date().toLocaleTimeString(),
    });
    setIsModalOpen(true);

    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const authHeaders: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (session?.access_token) {
        authHeaders['Authorization'] = `Bearer ${session.access_token}`;
      }

      const resp = await fetch('/api/personalization-status', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          tracking_id: cleanTracking,
        }),
      });

      const data = await resp.json();

      if (data.refund?.new_balance !== undefined) {
        dispatch(updateWalletBalance(data.refund.new_balance));
      }

      if (data.success) {
        setStatusResult(data);
        setModalReport({
          trackingId: cleanTracking,
          reference: data.reference || cleanTracking,
          serviceType: 'NIN Personalization',
          status: data.status || 'completed',
          reply: data.reply || data.message || 'Status retrieved successfully.',
          downloadUrl: data.download_url || data.pdf_url || null,
          refund: data.refund || null,
          data: data.data || null,
          checkedAt: new Date().toLocaleTimeString(),
        });
        loadHistory();
      } else {
        setCheckError(data.error || 'Failed to retrieve personalization status.');
        setModalReport({
          trackingId: cleanTracking,
          serviceType: 'NIN Personalization',
          status: 'failed',
          reply: data.error || 'Failed to retrieve personalization status from NIMC gateway.',
          refund: data.refund || null,
          checkedAt: new Date().toLocaleTimeString(),
        });
      }
    } catch (err: any) {
      const errMsg = err.message || 'Network error checking personalization status.';
      setCheckError(errMsg);
      setModalReport({
        trackingId: cleanTracking,
        serviceType: 'NIN Personalization',
        status: 'failed',
        reply: errMsg,
        checkedAt: new Date().toLocaleTimeString(),
      });
    } finally {
      setIsChecking(false);
    }
  };

  const isCompleted =
    statusResult &&
    (String(statusResult.status).toLowerCase() === 'completed' ||
      statusResult.personalized);

  const getStatusBadge = (status?: string, createdAt?: string) => {
    const s = String(status || '').toLowerCase();
    let isFresh = false;
    if (createdAt) {
      const ageMinutes = (Date.now() - new Date(createdAt).getTime()) / (1000 * 60);
      if (ageMinutes < 5) {
        isFresh = true;
      }
    }

    if (s.includes('new')) {
      return (
        <span className="inline-flex items-center gap-1.5 rounded-md bg-sky-100 px-2.5 py-1 text-[11px] font-bold text-sky-800 border border-sky-300">
          <Clock className="h-3 w-3" /> NEW
        </span>
      );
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

  const getSlipLabel = (serviceType?: string) => {
    const st = String(serviceType || '').toLowerCase();
    if (st.includes('vnin')) return 'VNIN';
    if (st.includes('premium')) return 'Premium';
    if (st.includes('standard')) return 'Standard';
    if (st.includes('regular')) return 'Regular';
    return 'Slip';
  };

  const pendingCount = historyRows.filter((r) => {
    const s = String(r.status || '').toLowerCase();
    return s.includes('pending') || s.includes('process') || s.includes('submitted') || s.includes('new');
  }).length;

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      {/* ── 1. Page Header ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 sm:h-12 sm:w-12 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#1a7a4a] to-[#0d4f2f] text-white shadow-sm">
            <PenTool className="h-5 w-5 sm:h-6 sm:w-6" />
          </div>
          <div>
            <h2 className="text-xl sm:text-2xl font-black text-gray-900 tracking-tight">
              NIN Personalization
            </h2>
            <p className="text-xs sm:text-sm text-gray-500">
              Generate &amp; download personalized NIN slips using Tracking ID | Fee: <strong className="text-[#008751]">{formatMoney(personalizationCost)}</strong>
            </p>
          </div>
        </div>

        <Link
          href="/dashboard"
          className="inline-flex items-center gap-1.5 self-start sm:self-auto rounded-lg border border-gray-300 bg-white px-3 py-1.5 sm:px-3.5 sm:py-2 text-xs sm:text-sm font-semibold text-gray-700 hover:bg-gray-50 hover:text-gray-900 transition-colors shadow-2xs"
        >
          <ArrowLeft className="h-3.5 w-3.5 sm:h-4 sm:w-4" /> Back to Dashboard
        </Link>
      </div>

      {/* ── 2. Notice Banners ── */}
      <div className="space-y-2.5">
        {/* Green Network Restored Notice Box */}
        <div className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50/90 px-3.5 py-2.5 sm:px-4 sm:py-3 text-xs sm:text-sm text-emerald-900">
          <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-[#008751]" />
          <div>
            <strong>Network Update:</strong> Personalization network is back! New personalization requests are now processing normally.
          </div>
        </div>

        {/* Blue Info Notice Box */}
        <div className="flex items-start gap-2.5 rounded-xl border border-sky-200 bg-sky-50/80 px-3.5 py-2.5 sm:px-4 sm:py-3 text-xs sm:text-sm text-sky-800">
          <Clock className="h-4 w-4 shrink-0 mt-0.5 text-sky-600" />
          <div>
            If you sent a personalization refresh request, please wait <strong>1–5 mins</strong> and then check again. Your updated result should be available.
          </div>
        </div>

        {/* Red Warning Notice Box */}
        <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50/80 px-3.5 py-2.5 sm:px-4 sm:py-3 text-xs sm:text-sm text-rose-800">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-600" />
          <div>
            <strong>Please note:</strong> Refunds are no longer available for this service, because we ourselves no longer receive refunds for failed services from the source.
          </div>
        </div>
      </div>

      {/* ── 3. Dual Forms Layout (Submit + Check Status) ── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6 items-start">
        {/* Card 1: Submit Request */}
        <div className="rounded-2xl border border-black/10 bg-white p-4 sm:p-6 shadow-xs space-y-4">
          <div className="flex items-center gap-2 border-b border-gray-100 pb-3">
            <Send className="h-5 w-5 text-[#008751]" />
            <h3 className="font-extrabold text-base text-gray-900">
              Request Personalization ({formatMoney(personalizationCost)})
            </h3>
          </div>

          <form onSubmit={handleSubmitPersonalization} className="space-y-4">
            <div>
              <label className="block text-xs sm:text-sm font-bold text-gray-700 mb-1">
                15-Character NIMC Tracking ID <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={trackingId}
                onChange={(e) => setTrackingId(e.target.value.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 25))}
                placeholder="e.g. S7Y0OG319000HEI"
                maxLength={25}
                className="w-full rounded-xl border border-gray-300 bg-gray-50/50 px-3.5 py-2.5 text-base sm:text-sm font-mono uppercase text-gray-900 placeholder:text-gray-400 focus:border-[#008751] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#008751]/15 transition-all"
                required
              />
              <p className="mt-1 text-[11px] text-gray-400">
                Enter your 15-character NIMC enrollment tracking ID (e.g. S7Y0OG319000HEI).
              </p>
            </div>

            <div>
              <label className="block text-xs sm:text-sm font-bold text-gray-700 mb-1">
                Slip Type
              </label>
              <select
                value={slipType}
                onChange={(e) => setSlipType(e.target.value)}
                className="w-full rounded-xl border border-gray-300 bg-gray-50/50 px-3.5 py-2.5 text-base sm:text-sm text-gray-900 focus:border-[#008751] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#008751]/15 transition-all"
              >
                <option value="premium">Premium Slip (Recommended)</option>
                <option value="standard">Standard Slip</option>
                <option value="regular">Regular Slip</option>
                <option value="vnin">VNIN Slip</option>
              </select>
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#008751] px-4 py-3 text-sm font-bold text-white hover:bg-[#007043] disabled:opacity-50 transition-colors shadow-xs"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" /> Submitting...
                </>
              ) : (
                <>
                  <PenTool className="h-4 w-4" /> Submit Personalization ({formatMoney(personalizationCost)})
                </>
              )}
            </button>
          </form>

          {submitError && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-semibold text-red-700">
              {submitError}
            </div>
          )}

          {submitSuccess && (
            <div className="rounded-xl border border-green-200 bg-green-50 p-4 text-xs text-green-900 space-y-1.5 animate-in fade-in-50">
              <div className="flex items-center gap-1.5 font-bold text-green-800 text-sm">
                <CheckCircle2 className="h-4 w-4 text-green-600" />
                Submitted Successfully!
              </div>
              <div>
                Tracking ID: <strong className="font-mono">{submitSuccess.tracking_id}</strong>
              </div>
              <div>
                Category: <strong>{submitSuccess.category}</strong> | Slip:{' '}
                <strong>{submitSuccess.slip_type}</strong>
              </div>
              <div className="text-gray-600 text-[11px] pt-1">
                {submitSuccess.provider_message}
              </div>
            </div>
          )}
        </div>

        {/* Card 2: Check Status & Download Slip */}
        <div className="rounded-2xl border border-black/10 bg-white p-4 sm:p-6 shadow-xs space-y-4">
          <div className="flex items-center gap-2 border-b border-gray-100 pb-3">
            <FileCheck className="h-5 w-5 text-sky-600" />
            <h3 className="font-extrabold text-base text-gray-900">
              Check Status &amp; Download Slip
            </h3>
          </div>

          <form onSubmit={handleCheckStatus} className="space-y-4">
            <div>
              <label className="block text-xs sm:text-sm font-bold text-gray-700 mb-1">
                15-Character Tracking ID
              </label>
              <input
                type="text"
                value={checkTrackingId}
                onChange={(e) => setCheckTrackingId(e.target.value.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 25))}
                placeholder="e.g. S7Y0OG319000HEI"
                maxLength={25}
                className="w-full rounded-xl border border-gray-300 bg-gray-50/50 px-3.5 py-2.5 text-base sm:text-sm font-mono uppercase text-gray-900 placeholder:text-gray-400 focus:border-sky-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-600/15 transition-all"
                required
              />
            </div>

            <button
              type="submit"
              disabled={isChecking}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-sky-600 bg-white px-4 py-3 text-sm font-bold text-sky-600 hover:bg-sky-50 disabled:opacity-50 transition-colors shadow-2xs"
            >
              {isChecking ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" /> Checking Status...
                </>
              ) : (
                <>
                  <RotateCcw className="h-4 w-4" /> Check Status &amp; Get Slip URL
                </>
              )}
            </button>
          </form>

          {checkError && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-semibold text-red-700">
              {checkError}
            </div>
          )}

          {statusResult && (
            <div
              className={`rounded-xl border p-4 text-xs space-y-2.5 animate-in fade-in-50 ${
                isCompleted
                  ? 'border-green-200 bg-green-50/90 text-green-900'
                  : String(statusResult.status).toLowerCase().includes('fail')
                  ? 'border-rose-200 bg-rose-50/90 text-rose-900'
                  : 'border-sky-200 bg-sky-50/90 text-sky-900'
              }`}
            >
              <div className="flex items-center justify-between font-bold text-sm">
                <span className="flex items-center gap-1.5">
                  {isCompleted ? (
                    <CheckCircle2 className="h-4 w-4 text-green-600" />
                  ) : String(statusResult.status).toLowerCase().includes('fail') ? (
                    <AlertCircle className="h-4 w-4 text-rose-600" />
                  ) : (
                    <Clock className="h-4 w-4 text-sky-600" />
                  )}
                  Status: {String(statusResult.status).toUpperCase()}
                </span>
                {getStatusBadge(statusResult.status)}
              </div>

              {statusResult.message && (
                <div className="text-gray-700">{statusResult.message}</div>
              )}

              {statusResult.data && (
                <div className="rounded-lg border border-gray-200 bg-white p-3 text-[11px] text-gray-800 space-y-1">
                  <div>
                    Name:{' '}
                    <strong>
                      {[
                        statusResult.data.firstName,
                        statusResult.data.lastName,
                      ]
                        .filter(Boolean)
                        .join(' ')}
                    </strong>
                  </div>
                  <div>
                    NIN:{' '}
                    <strong className="font-mono">
                      {statusResult.data.idNumber || '—'}
                    </strong>{' '}
                    | DOB:{' '}
                    <strong>{statusResult.data.dateOfBirth || '—'}</strong>
                  </div>
                </div>
              )}

              {/* Direct IPE / Special ABIS Action Link if status is IPE */}
              {(() => {
                const msg = String(statusResult.message || '').toLowerCase();
                const st = String(statusResult.status || '').toLowerCase();
                const isAbis = msg.includes('abis') || st.includes('abis');
                const isIpe = isAbis || st.includes('ipe') || msg.includes('ipe') || msg.includes('clearance required');

                if (!isIpe) return null;

                if (isAbis) {
                  return (
                    <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 space-y-2">
                      <div className="font-extrabold text-amber-800 text-xs flex items-center gap-1.5">
                        <Zap className="h-3.5 w-3.5 text-amber-600" /> Record Ready for ABIS!
                      </div>
                      <p className="text-[11px] text-amber-700 leading-tight">
                        This enrollment record requires Special IPE Clearance (Fee: ₦1,000).
                      </p>
                      <Link
                        href={`/ipe/?tracking_id=${encodeURIComponent(checkTrackingId)}&session=special&category=READY+FOR+ABIS`}
                        className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold py-2 text-xs uppercase tracking-wider transition-colors shadow-2xs"
                      >
                        <span>Send for Special IPE (ABIS)</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                  );
                }

                return (
                  <div className="rounded-xl border border-blue-500/40 bg-blue-500/10 p-3 space-y-2">
                    <div className="font-extrabold text-blue-800 text-xs flex items-center gap-1.5">
                      <AlertCircle className="h-3.5 w-3.5 text-blue-600" /> IPE Clearance Required
                    </div>
                    <p className="text-[11px] text-blue-700 leading-tight">
                      This enrollment record requires Standard IPE Clearance to proceed.
                    </p>
                    <Link
                      href={`/ipe/?tracking_id=${encodeURIComponent(checkTrackingId)}&session=standard&category=Standard+IPE`}
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold py-2 text-xs uppercase tracking-wider transition-colors shadow-2xs"
                    >
                      <span>Send for IPE Clearance</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                );
              })()}

              {(statusResult.download_url || isCompleted) ? (
                <div className="space-y-2 pt-2 border-t border-border/60">
                  <div className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
                    <span>Available Slip (Direct PDF Download):</span>
                  </div>
                  {(() => {
                    const selectedType = getSelectedSlipType(statusResult);

                    if (selectedType === 'STANDARD') {
                      return (
                        <button
                          type="button"
                          onClick={() => handleDownloadCardSlip('STANDARD')}
                          disabled={isDownloadingDirect !== null}
                          title="Download Standard Wallet ID-1 Card"
                          className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white px-4 py-2.5 text-xs font-black uppercase tracking-wider shadow-sm transition-all disabled:opacity-75 cursor-pointer"
                        >
                          {isDownloadingDirect === 'STANDARD' ? (
                            <>
                              <Loader2 className="h-4 w-4 animate-spin text-white" />
                              <span>DOWNLOADING STANDARD SLIP...</span>
                            </>
                          ) : (
                            <>
                              <Download className="h-4 w-4" />
                              <span>DOWNLOAD STANDARD SLIP</span>
                            </>
                          )}
                        </button>
                      );
                    }

                    if (selectedType === 'REGULAR') {
                      return (
                        <button
                          type="button"
                          onClick={() => handleDownloadCardSlip('REGULAR')}
                          disabled={isDownloadingDirect !== null}
                          title="Download Official Regular A4 NIMC Enrollment Slip"
                          className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-slate-700 hover:bg-slate-600 text-white px-4 py-2.5 text-xs font-black uppercase tracking-wider shadow-sm transition-all disabled:opacity-75 cursor-pointer"
                        >
                          {isDownloadingDirect === 'REGULAR' ? (
                            <>
                              <Loader2 className="h-4 w-4 animate-spin text-white" />
                              <span>DOWNLOADING REGULAR SLIP...</span>
                            </>
                          ) : (
                            <>
                              <Download className="h-4 w-4" />
                              <span>DOWNLOAD REGULAR SLIP</span>
                            </>
                          )}
                        </button>
                      );
                    }

                    // Default: Premium Slip
                    return (
                      <button
                        type="button"
                        onClick={() => handleDownloadCardSlip('PREMIUM')}
                        disabled={isDownloadingDirect !== null}
                        title="Download High-Resolution Authentic Premium NIN Slip"
                        className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-sky-600 to-blue-700 hover:from-sky-500 hover:to-blue-600 text-white px-4 py-2.5 text-xs font-black uppercase tracking-wider shadow-sm transition-all disabled:opacity-75 cursor-pointer"
                      >
                        {isDownloadingDirect === 'PREMIUM' ? (
                          <>
                            <Loader2 className="h-4 w-4 animate-spin text-white" />
                            <span>DOWNLOADING PREMIUM SLIP...</span>
                          </>
                        ) : (
                          <>
                            <Download className="h-4 w-4" />
                            <span>DOWNLOAD PREMIUM SLIP</span>
                          </>
                        )}
                      </button>
                    );
                  })()}
                </div>
              ) : (
                !isCompleted && (
                  <div className="text-[11px] text-gray-500 italic">
                    Download link will appear here once processing completes.
                  </div>
                )
              )}
            </div>
          )}
        </div>
      </div>

      {/* ── 4. Live Personalization Cards & Slips Feed (Matching Official UI) ── */}
      <PersonalizationSlipCards
        items={historyRows}
        onRefresh={loadHistory}
        isAdmin={isAdmin}
      />

      {/* ── Live Status Report Modal ── */}
      <LiveStatusReportModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        isLoading={isChecking && !modalReport?.reply}
        report={modalReport}
        onRefresh={() => modalReport && handleRowStatusCheck(modalReport.trackingId)}
      />
    </div>
  );
}

