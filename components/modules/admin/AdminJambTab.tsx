'use client';

import * as React from 'react';
import {
  CheckCircle2,
  Clock,
  Copy,
  Check,
  Download,
  GraduationCap,
  RefreshCw,
  Upload,
  XCircle,
  FileText,
} from 'lucide-react';
import { Button } from '@/components/ui/atoms/Button';
import { Input } from '@/components/ui/atoms/Input';
import { supabase } from '@/lib/supabase/client';
import {
  formatJambTemplateSummary,
  getJambDeliverable,
  getJambServiceByType,
} from '@/lib/jambServicesConfig';
import { formatMoney } from '@/helpers/format/formatMoney';

function getJambLifecycleState(row: any) {
  const stLower = String(row?.status || 'pending').toLowerCase().trim();
  const isRefunded = Boolean(row?.refunded) || stLower === 'refunded';
  const isFailed = !isRefunded && (stLower === 'failed' || stLower === 'rejected');
  const isCleared = !isRefunded && !isFailed && (stLower === 'completed' || stLower === 'cleared');
  const isProcessing = !isRefunded && !isFailed && !isCleared && stLower === 'processing';
  const isFinalized = isCleared || isRefunded || isFailed;
  return { stLower, isRefunded, isFailed, isCleared, isProcessing, isFinalized };
}

export function AdminJambTab() {
  const [rows, setRows] = React.useState<any[]>([]);
  const [total, setTotal] = React.useState(0);
  const [statusFilter, setStatusFilter] = React.useState<'all' | 'pending' | 'processing' | 'completed' | 'refunded' | 'failed'>('all');
  const [page, setPage] = React.useState(1);
  const [isLoading, setIsLoading] = React.useState(false);
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [replyDrafts, setReplyDrafts] = React.useState<Record<string, string>>({});
  const [deliverables, setDeliverables] = React.useState<Record<string, { dataUrl: string; fileName: string }>>({});
  const [copiedId, setCopiedId] = React.useState<string | null>(null);
  const [banner, setBanner] = React.useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const fileRefs = React.useRef<Record<string, HTMLInputElement | null>>({});

  const loadJamb = React.useCallback(async () => {
    setIsLoading(true);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const token = session?.access_token;
      const resp = await fetch(
        `/api/admin/jamb?status=${encodeURIComponent(statusFilter)}&page=${page}&limit=25`,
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
        setBanner({ type: 'error', text: json?.error || 'Failed loading JAMB queue.' });
      }
    } catch (err: any) {
      setBanner({ type: 'error', text: err?.message || 'Network error loading JAMB requests.' });
    } finally {
      setIsLoading(false);
    }
  }, [statusFilter, page]);

  React.useEffect(() => {
    loadJamb();
  }, [loadJamb]);

  React.useEffect(() => {
    const channel = supabase
      .channel('admin-jamb-live')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'verification_history' },
        (payload: any) => {
          const rec = payload?.new || payload?.old;
          if (!rec || String(rec.service_type || '').startsWith('jamb_')) {
            loadJamb();
          }
        }
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [loadJamb]);

  const handleFilePick = (rowId: string, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) {
      setBanner({ type: 'error', text: 'Attachment must be under 4MB.' });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setDeliverables((prev) => ({ ...prev, [rowId]: { dataUrl: reader.result as string, fileName: file.name } }));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleAction = async (row: any, action: 'processing' | 'completed' | 'rejected') => {
    if (getJambLifecycleState(row).isFinalized) return;

    if (
      action === 'rejected' &&
      !window.confirm(
        `Reject JAMB request ${row.reference || row.query_value} and refund ₦${Number(row.amount_charged || 0).toLocaleString()} to ${row.user_email}?`
      )
    ) {
      return;
    }

    setBusyId(row.id);
    setBanner(null);
    const attached = deliverables[row.id];

    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const token = session?.access_token;

      const resp = await fetch('/api/admin/jamb', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          id: row.id,
          action,
          reply: replyDrafts[row.id] || '',
          ...(action === 'completed' && attached
            ? { deliverableData: attached.dataUrl, deliverableName: attached.fileName }
            : {}),
        }),
      });
      const json = await resp.json();
      if (json?.success) {
        const msg =
          action === 'completed'
            ? `JAMB request ${row.reference || ''} marked Cleared.`
            : action === 'rejected'
              ? `Rejected & refunded ${json.refund ? formatMoney(json.refund.amount) : ''} to customer wallet.`
              : `JAMB request ${row.reference || ''} marked Processing.`;
        setBanner({ type: 'success', text: msg });
        await loadJamb();
      } else {
        setBanner({ type: 'error', text: json?.error || 'Failed to update status.' });
        if (json?.alreadyFinalized) await loadJamb();
      }
    } catch (err: any) {
      setBanner({ type: 'error', text: err?.message || 'Network error updating JAMB request.' });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-black/10 bg-white p-4 shadow-2xs">
        <div>
          <h3 className="text-sm sm:text-base font-bold text-gray-900 flex items-center gap-2">
            <GraduationCap className="h-4 w-4 text-[#008751]" />
            JAMB Services Processing Queue ({total})
          </h3>
          <p className="text-xs text-gray-500 mt-0.5">
            Attach official PDF Result Slips / Admission Letters, mark Cleared, or Reject &amp; Auto-Refund.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(['all', 'pending', 'processing', 'completed', 'refunded', 'failed'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => {
                setStatusFilter(st);
                setPage(1);
              }}
              className={`rounded-lg px-2.5 py-1.5 text-[11px] font-bold capitalize cursor-pointer border ${
                statusFilter === st
                  ? 'bg-[#008751] border-[#008751] text-white'
                  : 'bg-white border-gray-200 text-gray-700 hover:bg-gray-50'
              }`}
            >
              {st === 'completed' ? 'Cleared' : st}
            </button>
          ))}
          <Button variant="outline" size="sm" onClick={loadJamb} disabled={isLoading} className="text-xs h-8">
            <RefreshCw className={`h-3.5 w-3.5 mr-1 ${isLoading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
        </div>
      </div>

      {banner && (
        <div
          className={`rounded-xl border px-4 py-3 text-xs font-semibold ${
            banner.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-red-200 bg-red-50 text-red-700'
          }`}
        >
          {banner.text}
        </div>
      )}

      {rows.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-gray-200 bg-white p-10 text-center text-xs text-gray-400">
          {isLoading ? 'Loading JAMB requests...' : 'No JAMB requests match this filter.'}
        </div>
      ) : (
        <div className="space-y-3">
          {rows.map((row) => {
            const svc = getJambServiceByType(row.service_type);
            const rowState = getJambLifecycleState(row);
            const { isCleared, isRefunded, isFailed, isProcessing, isFinalized } = rowState;
            const formatted = formatJambTemplateSummary(row);
            const deliv = getJambDeliverable(row);
            const staged = deliverables[row.id];

            return (
              <div key={row.id} className="rounded-2xl border border-black/10 bg-white p-4 shadow-2xs space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 pb-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-xs text-gray-900">
                      {row.jamb_details?.serviceTitle || svc?.title || row.service_type}
                    </span>
                    <span className="font-mono text-xs font-bold text-[#008751] bg-emerald-50 px-2 py-0.5 rounded">
                      {row.jamb_details?.profileOrRegNo || row.query_value}
                    </span>
                    <span className="text-xs font-semibold text-gray-600">{row.user_email}</span>
                    <span className="text-xs font-bold text-gray-800">
                      {formatMoney(row.amount_charged || 0)}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    {isCleared ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-green-100 text-green-800 px-2.5 py-0.5 text-[11px] font-bold">
                        <CheckCircle2 className="h-3 w-3" /> Cleared
                      </span>
                    ) : isRefunded ? (
                      <span className="inline-flex items-center rounded-full bg-purple-100 text-purple-800 px-2.5 py-0.5 text-[11px] font-bold">
                        Refunded
                      </span>
                    ) : isFailed ? (
                      <span className="inline-flex items-center rounded-full bg-red-100 text-red-700 px-2.5 py-0.5 text-[11px] font-bold">
                        Failed
                      </span>
                    ) : isProcessing ? (
                      <span className="inline-flex items-center rounded-full bg-sky-100 text-sky-800 px-2.5 py-0.5 text-[11px] font-bold">
                        Processing
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 text-amber-800 px-2.5 py-0.5 text-[11px] font-bold">
                        <Clock className="h-3 w-3" /> Pending
                      </span>
                    )}
                    <span className="text-[11px] text-gray-400">
                      {new Date(row.created_at).toLocaleString()}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-start">
                  <div className="lg:col-span-7 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-gray-500 uppercase">Submitted Data</span>
                      <div className="flex items-center gap-2">
                        {row.jamb_details?.olevelFileData && (
                          <a
                            href={row.jamb_details.olevelFileData}
                            download={row.jamb_details.olevelFileName || `${row.reference}_olevel`}
                            className="inline-flex items-center gap-1 text-[11px] font-bold text-[#008751] hover:underline"
                          >
                            <FileText className="h-3 w-3" /> O&apos;Level File
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard?.writeText(formatted);
                            setCopiedId(row.id);
                            setTimeout(() => setCopiedId(null), 1500);
                          }}
                          className="inline-flex items-center gap-1 text-[11px] font-bold text-[#008751] hover:underline cursor-pointer"
                        >
                          {copiedId === row.id ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                          {copiedId === row.id ? 'Copied!' : 'Copy Template'}
                        </button>
                      </div>
                    </div>
                    <pre className="rounded-xl bg-gray-50 border border-gray-200 p-3 text-[11px] font-mono whitespace-pre-wrap text-gray-800 max-h-48 overflow-y-auto">
                      {formatted}
                    </pre>
                  </div>

                  <div className="lg:col-span-5 space-y-2.5">
                    {isFinalized ? (
                      <>
                        <div className="rounded-lg bg-gray-50 border border-gray-200 p-2.5 text-xs text-gray-700">
                          <span className="font-bold">{isCleared ? 'Clearance Note:' : 'Reply / Reason:'}</span>{' '}
                          {row.reply || '—'}
                        </div>
                        {deliv && (
                          <a
                            href={deliv.dataUrl}
                            download={deliv.fileName}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-[11px] font-bold text-[#008751]"
                          >
                            <Download className="h-3.5 w-3.5" /> {deliv.fileName}
                          </a>
                        )}
                        {isCleared && (
                          <button
                            type="button"
                            disabled
                            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-100 border border-emerald-300 px-3 py-1.5 text-[11px] font-extrabold text-emerald-800 cursor-not-allowed"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" /> Cleared
                          </button>
                        )}
                      </>
                    ) : (
                      <>
                        <Input
                          type="text"
                          value={replyDrafts[row.id] ?? ''}
                          onChange={(e) => setReplyDrafts((prev) => ({ ...prev, [row.id]: e.target.value }))}
                          placeholder="Remark or rejection reason..."
                          className="h-9 text-xs bg-white border-gray-200"
                        />

                        <div>
                          <input
                            ref={(el) => { fileRefs.current[row.id] = el; }}
                            type="file"
                            accept="application/pdf,image/*"
                            onChange={(e) => handleFilePick(row.id, e)}
                            className="hidden"
                          />
                          <button
                            type="button"
                            onClick={() => fileRefs.current[row.id]?.click()}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50 hover:bg-sky-100 px-3 py-1.5 text-[11px] font-bold text-sky-800 cursor-pointer"
                          >
                            <Upload className="h-3.5 w-3.5" />
                            {staged ? `Attached: ${staged.fileName}` : 'Attach PDF Slip / Letter'}
                          </button>
                        </div>

                        <div className="flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            disabled={busyId === row.id || isProcessing}
                            onClick={() => handleAction(row, 'processing')}
                            className="inline-flex items-center gap-1 rounded-lg bg-sky-50 hover:bg-sky-100 border border-sky-200 px-2.5 py-1.5 text-[11px] font-bold text-sky-800 disabled:opacity-50 cursor-pointer"
                          >
                            <Clock className="h-3 w-3" /> Processing
                          </button>
                          <button
                            type="button"
                            disabled={busyId === row.id}
                            onClick={() => handleAction(row, 'completed')}
                            className="inline-flex items-center gap-1 rounded-lg bg-[#008751] hover:bg-[#007043] px-3 py-1.5 text-[11px] font-bold text-white disabled:opacity-50 cursor-pointer"
                          >
                            <CheckCircle2 className="h-3 w-3" /> Complete
                          </button>
                          <button
                            type="button"
                            disabled={busyId === row.id}
                            onClick={() => handleAction(row, 'rejected')}
                            className="inline-flex items-center gap-1 rounded-lg bg-red-50 hover:bg-red-100 border border-red-200 px-2.5 py-1.5 text-[11px] font-bold text-red-700 disabled:opacity-50 cursor-pointer"
                          >
                            <XCircle className="h-3 w-3" /> Reject &amp; Refund
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
