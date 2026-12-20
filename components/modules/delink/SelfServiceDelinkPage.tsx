'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Clock,
  RefreshCw,
  ShieldCheck,
  Unlink,
  Eye,
  Mail,
  X,
} from 'lucide-react';
import { ContentWidthContainer } from '@/components/ui/molecules/ContentWidthContainer';
import { Input } from '@/components/ui/atoms/Input';
import { useAppDispatch, useAppSelector } from '@/redux/hooks';
import { updateWalletBalance } from '@/redux/slices/authSlice';
import { formatMoney } from '@/helpers/format/formatMoney';
import { supabase } from '@/lib/supabase/client';
import { ServicePaymentConnector } from '@/components/modules/fund/ServicePaymentConnector';
import { isValidStrictEmail } from '@/lib/dataCorrectionConfig';

const DELINK_COST = 6000;

function getDelinkStatusBadge(status?: string, refunded?: boolean) {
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

export function SelfServiceDelinkPage() {
  const dispatch = useAppDispatch();
  const currentUser = useAppSelector((state) => state.auth.currentUser);

  const [nin, setNin] = React.useState('');
  const [email, setEmail] = React.useState('');
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [statusMsg, setStatusMsg] = React.useState<{
    type: 'success' | 'error';
    text: string;
    ref?: string;
  } | null>(null);
  const [historyRows, setHistoryRows] = React.useState<any[]>([]);
  const [isRefreshing, setIsRefreshing] = React.useState(false);
  const [detailModal, setDetailModal] = React.useState<any | null>(null);
  const [submitPaySignal, setSubmitPaySignal] = React.useState(0);
  const [showUnavailableNotice, setShowUnavailableNotice] = React.useState(true);

  const loadHistory = React.useCallback(async () => {
    if (!currentUser?.id && !currentUser?.email) return;
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token;
      const resp = await fetch('/api/delink', {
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
      console.warn('Delink history load error:', e);
    }
  }, [currentUser?.id, currentUser?.email]);

  React.useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  React.useEffect(() => {
    if (!currentUser?.id && !currentUser?.email) return;
    const channel = supabase
      .channel(`delink-live-${currentUser?.id || 'user'}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'verification_history' },
        (payload: any) => {
          const rec = payload?.new || payload?.old;
          if (!rec || rec.service_type === 'self_service_delink') {
            loadHistory();
          }
        }
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [currentUser?.id, currentUser?.email, loadHistory]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);

    const cleanNin = nin.replace(/\D/g, '').trim();
    if (!/^\d{11}$/.test(cleanNin)) {
      setStatusMsg({ type: 'error', text: 'NIN must be exactly 11 numeric digits (0-9).' });
      return;
    }
    if (!isValidStrictEmail(email)) {
      setStatusMsg({ type: 'error', text: 'Please enter a valid email address with @ (e.g. name@gmail.com or name@yahoo.com).' });
      return;
    }

    const balance = Number(currentUser?.wallet_balance || 0);
    if (balance < DELINK_COST) {
      setStatusMsg({
        type: 'error',
        text: `Insufficient wallet balance (${formatMoney(balance)}). Self Service Delink requires ${formatMoney(DELINK_COST)}. Transfer to your virtual account or complete payment via Monnify to submit.`,
      });
      setSubmitPaySignal((s) => s + 1);
      return;
    }

    setIsSubmitting(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token;

      const resp = await fetch('/api/delink', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          nin: cleanNin,
          email: email.trim(),
        }),
      });

      const result = await resp.json();
      if (result.success) {
        if (result.new_balance !== undefined) {
          dispatch(updateWalletBalance(result.new_balance));
        }
        setStatusMsg({
          type: 'success',
          text: `Self Service Delink queued (${formatMoney(DELINK_COST)} debited)! Your request has been queued and will be submitted as soon as network is back.`,
          ref: result.reference,
        });
        setNin('');
        setEmail('');
        loadHistory();
      } else {
        if (resp.status === 402 || /insufficient/i.test(String(result?.error || ''))) {
          setSubmitPaySignal((s) => s + 1);
        }
        setStatusMsg({
          type: 'error',
          text: result.error || 'Failed to submit Self Service Delink request.',
        });
      }
    } catch (err: any) {
      setStatusMsg({
        type: 'error',
        text: err?.message || 'Network error submitting Self Service Delink.',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <ContentWidthContainer variant="narrow" className="py-5 space-y-5">
      <div>
        <Link
          href="/dashboard"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-[#008751] transition-colors mb-1.5"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Dashboard
        </Link>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="text-xl sm:text-2xl font-black tracking-tight text-foreground flex items-center gap-2">
              <Unlink className="h-5 w-5 text-[#008751]" />
              Self Service Delink
            </h1>
            <p className="text-xs text-muted-foreground mt-0.5">
              Submit your 11-digit NIN and email address for Self Service Delink processing.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 px-2.5 py-1 text-[11px] font-bold text-amber-900">
              <Clock className="h-3 w-3" />
              24–48 hrs
            </span>
            <span className="inline-flex items-center rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 text-xs font-black text-[#008751]">
              Fee: {formatMoney(DELINK_COST)}
            </span>
          </div>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 flex items-start gap-2.5 text-xs text-amber-950 shadow-2xs">
          <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5 animate-pulse" />
          <div>
            <span className="font-extrabold">Service Temporarily Unavailable (Network Notice):</span>{' '}
            The Self Service Delink portal is currently experiencing network downtime. Please go ahead and make your submission now so your request is queued for processing as soon as network is back.
          </div>
        </div>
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

          <div>
            <label className="block text-xs font-bold text-gray-800 mb-1.5">
              Email Address <span className="text-red-500">*</span>
            </label>
            <div className="relative">
              <Mail className="h-4 w-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <Input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value.replace(/\s+/g, ''))}
                placeholder="e.g. customer@gmail.com or customer@yahoo.com"
                className="h-11 pl-9 text-sm bg-white border-gray-300 focus:border-[#008751]"
                required
              />
            </div>
          </div>

          {/* Small Processing Duration Note */}
          <div className="rounded-xl border border-amber-200 bg-amber-50/85 px-3.5 py-2 flex items-center gap-2 text-[11px] font-semibold text-amber-950">
            <Clock className="h-3.5 w-3.5 text-amber-700 shrink-0" />
            <span>Note: Self Service Delink takes 24 to 48 hours.</span>
          </div>

          {/* Payment Gateway & Dedicated Virtual Account Connector */}
          <ServicePaymentConnector
            serviceLabel="Self Service Delink"
            requiredAmount={DELINK_COST}
            redirectPath="/delink"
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

          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-2 border-t border-gray-100">
            <div className="flex items-center gap-2 text-[11px] text-gray-500">
              <ShieldCheck className="h-4 w-4 text-[#008751] shrink-0" />
              <span>Wallet Balance: <strong>{formatMoney(currentUser?.wallet_balance || 0)}</strong></span>
            </div>
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#008751] hover:bg-[#007043] text-white px-6 py-3 text-xs sm:text-sm font-bold shadow-xs transition-all disabled:opacity-60 cursor-pointer"
            >
              {isSubmitting ? (
                <>
                  <RefreshCw className="h-4 w-4 animate-spin" />
                  Processing...
                </>
              ) : (
                <>
                  Submit
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </div>
        </div>
      </form>

      {/* History List */}
      <div className="rounded-2xl border border-black/10 bg-white shadow-xs overflow-hidden">
        <div className="flex items-center justify-between gap-3 px-4 py-3.5 border-b border-black/10">
          <div>
            <h3 className="text-sm font-bold text-gray-900">
              My Self Service Delink Requests
            </h3>
            <p className="text-[11px] text-gray-500">
              Real-time status updates from Admin processing desk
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
              No Self Service Delink requests submitted yet.
            </div>
          ) : (
            historyRows.map((row) => (
              <div
                key={row.id}
                className="rounded-xl border border-gray-200 bg-white p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs"
              >
                <div className="space-y-1 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-bold text-xs text-gray-900">
                      {row.query_value}
                    </span>
                    {getDelinkStatusBadge(row.status, row.refunded)}
                    <span className="text-xs font-bold text-gray-700">
                      {formatMoney(row.amount_charged || DELINK_COST)}
                    </span>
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
            ))
          )}
        </div>
      </div>

      {detailModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div
            className="absolute inset-0 bg-black/60 backdrop-blur-xs"
            onClick={() => setDetailModal(null)}
          />
          <div className="relative z-10 w-full max-w-md rounded-2xl bg-white border border-gray-200 shadow-2xl p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-gray-900">Self Service Delink</h3>
                <div className="text-[11px] font-mono text-gray-500">{detailModal.reference}</div>
              </div>
              {getDelinkStatusBadge(detailModal.status, detailModal.refunded)}
            </div>
            <div className="rounded-xl bg-gray-50 border border-gray-200 p-3 text-xs space-y-1">
              <div><strong>NIN Number:</strong> <span className="font-mono">{detailModal.query_value}</span></div>
              <div><strong>Email:</strong> {detailModal.delink_details?.email || '—'}</div>
              <div><strong>Fee:</strong> {formatMoney(detailModal.amount_charged || DELINK_COST)}</div>
            </div>
            <div className="rounded-xl bg-emerald-50/70 border border-emerald-200 p-3 text-xs text-gray-800">
              <div className="font-bold text-[#008751] mb-1">Admin Status / Reply:</div>
              <p className="whitespace-pre-wrap">{detailModal.reply || 'Pending processing'}</p>
            </div>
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

      {/* ── Flashing Service Unavailable / Queue Notice Modal (remains active until explicitly removed) ── */}
      {showUnavailableNotice && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delink-unavailable-notice-title"
        >
          <div
            className="absolute inset-0 bg-black/60 backdrop-blur-xs transition-opacity"
            onClick={() => setShowUnavailableNotice(false)}
          />
          <div className="relative z-10 w-full max-w-md rounded-2xl border border-amber-200 bg-white shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="h-1.5 w-full bg-gradient-to-r from-amber-500 via-orange-500 to-amber-500 animate-pulse" />
            <button
              type="button"
              onClick={() => setShowUnavailableNotice(false)}
              aria-label="Close notice"
              className="absolute right-3.5 top-4 rounded-lg p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600 transition-colors cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="p-6 text-center space-y-4">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-100 text-amber-700 border border-amber-200 animate-pulse">
                <AlertTriangle className="h-6 w-6" />
              </div>

              <div className="space-y-1.5">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-800">
                  <span className="h-1.5 w-1.5 rounded-full bg-amber-600 animate-ping" />
                  Temporary Notice
                </span>
                <h3
                  id="delink-unavailable-notice-title"
                  className="text-lg font-black text-gray-900 tracking-tight"
                >
                  Service Currently Unavailable
                </h3>
              </div>

              <div className="rounded-xl border border-amber-200/80 bg-amber-50/70 p-3.5 text-xs sm:text-sm text-amber-950 leading-relaxed space-y-1.5">
                <p>
                  The <strong>Self Service Delink</strong> service is temporarily unavailable due to network issues.
                </p>
                <p>
                  Please <strong>go ahead and submit your request</strong> now to queue it for immediate submission when the network is back.
                </p>
              </div>

              <button
                type="button"
                onClick={() => setShowUnavailableNotice(false)}
                className="w-full inline-flex items-center justify-center rounded-xl bg-[#008751] hover:bg-[#007043] text-white px-5 py-2.5 text-xs sm:text-sm font-bold shadow-xs transition-colors cursor-pointer"
              >
                Continue to Queue Submission
              </button>
            </div>
          </div>
        </div>
      )}
    </ContentWidthContainer>
  );
}
