'use client';

import * as React from 'react';
import {
  CheckCircle2,
  Clock,
  Copy,
  Check,
  Download,
  FileEdit,
  RefreshCw,
  XCircle,
} from 'lucide-react';
import { Button } from '@/components/ui/atoms/Button';
import { Input } from '@/components/ui/atoms/Input';
import { supabase } from '@/lib/supabase/client';
import {
  formatCorrectionTemplateSummary,
  getCorrectionSession,
} from '@/lib/dataCorrectionConfig';
import { formatMoney } from '@/helpers/format/formatMoney';

function getCorrectionLifecycleState(row: any) {
  const stLower = String(row?.status || 'pending').toLowerCase().trim();
  const isRefunded = Boolean(row?.refunded) || stLower === 'refunded';
  const isFailed = !isRefunded && (stLower === 'failed' || stLower === 'rejected');
  const isCleared =
    !isRefunded &&
    !isFailed &&
    (stLower === 'completed' || stLower === 'cleared');
  const isProcessing = !isRefunded && !isFailed && !isCleared && stLower === 'processing';
  const isFinalized = isCleared || isRefunded || isFailed;
  return { stLower, isRefunded, isFailed, isCleared, isProcessing, isFinalized };
}

export function AdminCorrectionsTab() {
  const [rows, setRows] = React.useState<any[]>([]);
  const [total, setTotal] = React.useState(0);
  const [statusFilter, setStatusFilter] = React.useState<'all' | 'pending' | 'processing' | 'completed' | 'refunded' | 'failed'>('all');
  const [page, setPage] = React.useState(1);
  const [isLoading, setIsLoading] = React.useState(false);
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [replyDrafts, setReplyDrafts] = React.useState<Record<string, string>>({});
  const [copiedId, setCopiedId] = React.useState<string | null>(null);
  const [banner, setBanner] = React.useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const loadCorrections = React.useCallback(async () => {
    setIsLoading(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token;
      const resp = await fetch(
        `/api/admin/corrections?status=${encodeURIComponent(statusFilter)}&page=${page}&limit=25`,
        {
          cache: 'no-store',
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        }
      );
      const json = await resp.json();
      if (json?.success) {
        setRows(Array.isArray(json.rows) ? json.rows : []);
        setTotal(Number(json.total || 0));
      } else {
        setBanner({ type: 'error', text: json?.error || 'Failed loading correction queue.' });
      }
    } catch (err: any) {
      setBanner({ type: 'error', text: err?.message || 'Network error loading corrections.' });
    } finally {
      setIsLoading(false);
    }
  }, [statusFilter, page]);

  React.useEffect(() => {
    loadCorrections();
  }, [loadCorrections]);

  React.useEffect(() => {
    const channel = supabase
      .channel('admin-corrections-live')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'verification_history' },
        (payload: any) => {
          const rec = payload?.new || payload?.old;
          const st = String(rec?.service_type || '');
          if (!rec || st.startsWith('data_correction') || st === 'self_service_delink') {
            loadCorrections();
          }
        }
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [loadCorrections]);

  const handleAction = async (row: any, action: 'processing' | 'completed' | 'rejected') => {
    if (getCorrectionLifecycleState(row).isFinalized) {
      return;
    }

    const id = row.id;
    setBusyId(id);
    setBanner(null);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token;
      const resp = await fetch('/api/admin/corrections', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          id,
          action,
          reply: replyDrafts[id] || '',
        }),
      });
      const json = await resp.json();
      if (json?.success) {
        setRows((prev) =>
          prev.map((item) => {
            if (item.id !== id) return item;
            if (json.record) return { ...item, ...json.record };
            return {
              ...item,
              status: action === 'rejected' ? 'refunded' : action,
              success: action === 'completed',
              refunded: action === 'rejected' ? true : item.refunded,
            };
          })
        );
        setBanner({
          type: 'success',
          text:
            action === 'completed'
              ? 'Correction marked as Cleared.'
              : action === 'rejected'
                ? `Request rejected${json.refund ? ` and ₦${json.refund.amount.toLocaleString()} refunded` : ''}.`
                : 'Request marked as Processing.',
        });
        loadCorrections();
      } else {
        setBanner({ type: 'error', text: json?.error || 'Update failed.' });
        if (json?.alreadyFinalized) {
          loadCorrections();
        }
      }
    } catch (err: any) {
      setBanner({ type: 'error', text: err?.message || 'Error updating record.' });
    } finally {
      setBusyId(null);
    }
  };

  const totalPages = Math.max(1, Math.ceil(total / 25));

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {(['all', 'pending', 'processing', 'completed', 'refunded', 'failed'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => {
                setStatusFilter(st);
                setPage(1);
              }}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold capitalize border transition-colors cursor-pointer ${
                statusFilter === st
                  ? 'bg-[#008751] text-white border-[#008751]'
                  : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50'
              }`}
            >
              {st === 'completed' ? 'Cleared' : st}
            </button>
          ))}
        </div>

        <Button
          variant="outline"
          size="sm"
          onClick={loadCorrections}
          disabled={isLoading}
          className="text-xs h-8 bg-white gap-1.5"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />
          Refresh Queue ({total})
        </Button>
      </div>

      {banner && (
        <div
          className={`rounded-lg border px-3 py-2 text-xs font-medium ${
            banner.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-red-200 bg-red-50 text-red-700'
          }`}
        >
          {banner.text}
        </div>
      )}

      {rows.length === 0 ? (
        <div className="rounded-xl border border-gray-200 bg-white p-8 text-center text-xs text-gray-400 italic">
          {isLoading ? 'Loading data correction submissions...' : 'No data correction requests found for this filter.'}
        </div>
      ) : (
        <div className="space-y-3">
          {rows.map((row) => {
            const sDef = getCorrectionSession(row.service_type);
            const rowState = getCorrectionLifecycleState(row);
            const summaryText = row.correction_details
              ? formatCorrectionTemplateSummary(row.correction_details, row.reference, true)
              : `NIN: ${row.query_value}\nName: ${[row.last_name, row.first_name, row.middle_name].filter(Boolean).join(' ')}\nNew DOB: ${row.date_of_birth || '—'}`;
            const isBusy = busyId === row.id;

            const statusBadge = rowState.isRefunded ? (
              <span className="rounded bg-red-50 border border-red-200 px-2 py-0.5 text-[10px] font-bold uppercase text-red-700">
                REFUNDED
              </span>
            ) : rowState.isFailed ? (
              <span className="rounded bg-red-50 border border-red-200 px-2 py-0.5 text-[10px] font-bold uppercase text-red-700">
                FAILED
              </span>
            ) : rowState.isCleared ? (
              <span className="rounded bg-emerald-50 border border-emerald-300 px-2 py-0.5 text-[10px] font-bold uppercase text-emerald-700">
                CLEARED
              </span>
            ) : rowState.isProcessing ? (
              <span className="rounded bg-sky-50 border border-sky-200 px-2 py-0.5 text-[10px] font-bold uppercase text-sky-700">
                PROCESSING
              </span>
            ) : (
              <span className="rounded bg-amber-50 border border-amber-200 px-2 py-0.5 text-[10px] font-bold uppercase text-amber-800">
                PENDING
              </span>
            );

            return (
              <div
                key={row.id}
                className="rounded-xl border border-gray-200 bg-white p-4 shadow-2xs space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-2 border-b border-gray-100 pb-2.5">
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <FileEdit className="h-4 w-4 text-[#008751]" />
                      <span className="font-mono font-bold text-xs text-gray-900">
                        NIN: {row.query_value}
                      </span>
                      <span className="rounded bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-bold text-[#008751]">
                        {sDef.label}
                      </span>
                      <span className="rounded bg-gray-100 px-2 py-0.5 font-mono text-[10px] text-gray-700">
                        {row.reference}
                      </span>
                      {statusBadge}
                    </div>
                    <div className="text-[11px] text-gray-500 flex flex-wrap items-center gap-2">
                      <span>Submitted by: <strong>{row.user_email}</strong></span>
                      <span>·</span>
                      <span>Fee: <strong>{formatMoney(row.amount_charged || 0)}</strong></span>
                      <span>·</span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3 w-3" />
                        {new Date(row.created_at).toLocaleString()}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {row.photo_data && (
                      <a
                        href={row.photo_data}
                        download={`${row.query_value}_passport.jpg`}
                        className="inline-flex items-center gap-1 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 px-2.5 py-1.5 text-[11px] font-bold text-gray-700"
                      >
                        <Download className="h-3.5 w-3.5" /> Passport
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(summaryText);
                        setCopiedId(row.id);
                        setTimeout(() => setCopiedId(null), 2000);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#2563eb] hover:bg-[#1d4ed8] text-white px-2.5 py-1.5 text-[11px] font-bold cursor-pointer"
                    >
                      {copiedId === row.id ? <><Check className="h-3.5 w-3.5" /> Copied</> : <><Copy className="h-3.5 w-3.5" /> Copy Template</>}
                    </button>
                  </div>
                </div>

                <div className="flex flex-col md:flex-row gap-3">
                  {row.photo_data && (
                    <img
                      src={row.photo_data}
                      alt="Passport"
                      className="h-24 w-24 shrink-0 rounded-lg object-cover border border-gray-200"
                    />
                  )}
                  <pre className="flex-1 rounded-lg bg-gray-50 border border-gray-200 p-3 text-[11px] font-mono text-gray-700 whitespace-pre-wrap overflow-x-auto max-h-56">
                    {summaryText}
                  </pre>
                </div>

                {/* Admin Reply + Actions */}
                {!rowState.isFinalized ? (
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-1">
                    <Input
                      placeholder="Admin status note / tracking ID reply for customer..."
                      value={replyDrafts[row.id] ?? ''}
                      onChange={(e) =>
                        setReplyDrafts((prev) => ({ ...prev, [row.id]: e.target.value }))
                      }
                      className="h-9 text-xs flex-1"
                    />
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleAction(row, 'processing')}
                        className="inline-flex items-center gap-1 rounded-lg bg-sky-600 hover:bg-sky-700 text-white px-3 py-2 text-[11px] font-bold disabled:opacity-50 cursor-pointer"
                      >
                        <Clock className="h-3.5 w-3.5" /> Processing
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleAction(row, 'completed')}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#008751] hover:bg-[#007043] text-white px-3 py-2 text-[11px] font-bold disabled:opacity-50 cursor-pointer"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" /> Complete
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleAction(row, 'rejected')}
                        className="inline-flex items-center gap-1 rounded-lg bg-red-600 hover:bg-red-700 text-white px-3 py-2 text-[11px] font-bold disabled:opacity-50 cursor-pointer"
                      >
                        <XCircle className="h-3.5 w-3.5" /> Reject &amp; Refund
                      </button>
                    </div>
                  </div>
                ) : (
                  <div
                    className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs ${
                      rowState.isCleared
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                        : 'border-red-200 bg-red-50 text-red-900'
                    }`}
                  >
                    <p className="flex-1 min-w-[200px]">
                      <strong>
                        {rowState.isCleared ? 'Clearance Note:' : rowState.isRefunded ? 'Refund Note:' : 'Failure Note:'}
                      </strong>{' '}
                      {row.reply ||
                        (rowState.isCleared
                          ? 'NIN Data Correction cleared successfully.'
                          : rowState.isRefunded
                            ? 'Refunded to customer wallet.'
                            : 'Request failed.')}
                    </p>
                    {rowState.isCleared && (
                      <button
                        type="button"
                        disabled
                        aria-disabled="true"
                        className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-100 text-emerald-800 px-3 py-1.5 text-[11px] font-bold cursor-not-allowed pointer-events-none"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" /> Cleared
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {totalPages > 1 && (
        <div className="flex items-center justify-between pt-2 text-xs text-gray-600">
          <span>Page {page} of {totalPages}</span>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="h-8 text-xs"
            >
              Previous
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="h-8 text-xs"
            >
              Next
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
