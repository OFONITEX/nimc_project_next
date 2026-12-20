'use client';
// [GUARDRAIL: validation_status_api] — Locked by guardrails.manifest.json. Run `npm run guardrails:open -- validation_status_api` before editing.

import * as React from 'react';
import { Eye, Loader2, RefreshCw } from 'lucide-react';
import { useAppSelector } from '@/redux/hooks';
import { supabase } from '@/lib/supabase/client';
import { ParsedValidationReport, parseValidationHistoryRow } from '@/lib/validationReport';
import { ValidationResponseModal } from './ValidationResponseModal';

export interface ValidationReportCardsProps {
  items: any[];
  onRefresh: () => Promise<any> | any;
  isAdmin?: boolean;
}

export function ValidationReportCards({
  items,
  onRefresh,
}: ValidationReportCardsProps) {
  const currentUser = useAppSelector((state) => state.auth.currentUser);
  const [realtimeOverrides, setRealtimeOverrides] = React.useState<
    Record<string, Partial<ParsedValidationReport>>
  >({});
  const [checkingIds, setCheckingIds] = React.useState<Record<string, boolean>>({});
  const [activeModalId, setActiveModalId] = React.useState<string | null>(null);
  const [isRefreshingAll, setIsRefreshingAll] = React.useState(false);
  const [lastSyncedAt, setLastSyncedAt] = React.useState<string | null>(null);

  const inFlightRef = React.useRef<Set<string>>(new Set());
  const lastSyncTimeRef = React.useRef<Map<string, number>>(new Map());
  const pollCursorRef = React.useRef<number>(0);

  // Every account only sees validation requests submitted under its own account
  const visibleRows = React.useMemo(() => {
    const emailLow = (currentUser?.email || '').toLowerCase().trim();
    if (!currentUser?.id && !emailLow) return [];
    return items.filter(
      (r) =>
        (currentUser?.id && r.user_id === currentUser.id) ||
        (emailLow && (r.user_email || '').toLowerCase().trim() === emailLow)
    );
  }, [items, currentUser?.id, currentUser?.email]);

  const parsedReports = React.useMemo(() => {
    return visibleRows.map((row) => {
      const base = parseValidationHistoryRow(row);
      const ov = realtimeOverrides[base.id];
      if (!ov) return base;
      return {
        ...base,
        ...ov,
      };
    });
  }, [visibleRows, realtimeOverrides]);

  const reportsRef = React.useRef<ParsedValidationReport[]>([]);
  React.useEffect(() => {
    reportsRef.current = parsedReports;
  }, [parsedReports]);

  const syncRecordStatus = React.useCallback(
    async (report: ParsedValidationReport, isSilent = false) => {
      const lookupRef = report.reference || report.nin;
      if (!lookupRef || inFlightRef.current.has(report.id)) return;

      // Prevent duplicate silent polling bursts that trigger provider rate limits
      const lastTs = lastSyncTimeRef.current.get(report.id) || 0;
      if (isSilent && Date.now() - lastTs < 15000) return;

      inFlightRef.current.add(report.id);
      lastSyncTimeRef.current.set(report.id, Date.now());

      if (!isSilent) {
        setCheckingIds((prev) => ({ ...prev, [report.id]: true }));
      }

      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();
        const token = session?.access_token;

        const endpoint = report.isV2 ? '/api/validation/v2-status' : '/api/validation-status';
        const resp = await fetch(endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({
            reference: report.reference || lookupRef,
            batch_id: report.isV2 ? report.reference || lookupRef : undefined,
            nin: report.nin || undefined,
          }),
        });

        const data = await resp.json().catch(() => null);
        if (data && data.status) {
          setLastSyncedAt(new Date().toLocaleTimeString());
          setRealtimeOverrides((prev) => ({
            ...prev,
            [report.id]: {
              status: data.status,
              displayStatus:
                data.displayStatus ||
                (data.status === 'completed'
                  ? 'Successful'
                  : data.status === 'failed'
                    ? 'Failed'
                    : data.status === 'new'
                      ? 'new'
                      : 'In-Progress'),
              reason: data.reason || prev[report.id]?.reason || report.reason,
              reply: data.reply !== undefined ? String(data.reply) : (prev[report.id]?.reply ?? report.reply),
              trackingId:
                data.tracking_id !== undefined
                  ? data.tracking_id
                  : (prev[report.id]?.trackingId ?? report.trackingId),
              photo: data.photo || data.data?.photo || prev[report.id]?.photo || report.photo,
              needsLiveSync: false,
            },
          }));
        }
      } catch (err) {
        console.warn('Validation live sync error:', err);
      } finally {
        inFlightRef.current.delete(report.id);
        if (!isSilent) {
          setCheckingIds((prev) => ({ ...prev, [report.id]: false }));
        }
      }
    },
    []
  );

  // Automatic real-time polling from provider for active / unhydrated records (gentle 30s cadence)
  React.useEffect(() => {
    let cancelled = false;

    const pollActive = async () => {
      if (cancelled) return;
      const list = reportsRef.current || [];
      const needSync = list.filter((r) => !inFlightRef.current.has(r.id) && r.needsLiveSync);
      if (needSync.length === 0) return;

      const count = Math.min(2, needSync.length);
      const batch: ParsedValidationReport[] = [];
      for (let i = 0; i < count; i++) {
        const idx = (pollCursorRef.current + i) % needSync.length;
        batch.push(needSync[idx]);
      }
      pollCursorRef.current = (pollCursorRef.current + count) % needSync.length;

      for (const item of batch) {
        if (cancelled) break;
        await syncRecordStatus(item, true);
      }
    };

    const initialTimer = setTimeout(pollActive, 1200);
    const intervalTimer = setInterval(pollActive, 30000);
    return () => {
      cancelled = true;
      clearTimeout(initialTimer);
      clearInterval(intervalTimer);
    };
  }, [syncRecordStatus]);

  // Also trigger quick sync when new unhydrated IDs arrive
  const activeKey = React.useMemo(
    () =>
      parsedReports
        .filter((r) => r.needsLiveSync)
        .map((r) => r.id)
        .slice(0, 10)
        .join(','),
    [parsedReports]
  );
  const seenKeyRef = React.useRef<string>('');
  React.useEffect(() => {
    if (!activeKey || activeKey === seenKeyRef.current) return;
    seenKeyRef.current = activeKey;
    const t = setTimeout(async () => {
      const candidates = (reportsRef.current || []).filter(
        (r) => !inFlightRef.current.has(r.id) && r.needsLiveSync
      );
      for (const item of candidates.slice(0, 2)) {
        await syncRecordStatus(item, true);
      }
    }, 1500);
    return () => clearTimeout(t);
  }, [activeKey, syncRecordStatus]);

  const handleOpenReplyModal = (report: ParsedValidationReport) => {
    setActiveModalId(report.id);
    // Stream fresh provider status whenever View Reply is clicked
    syncRecordStatus(report, false);
  };

  const handleManualRefreshAll = async () => {
    setIsRefreshingAll(true);
    try {
      await onRefresh?.();
      const candidates = (reportsRef.current || []).slice(0, 5);
      for (const item of candidates) {
        await syncRecordStatus(item, true);
      }
      setLastSyncedAt(new Date().toLocaleTimeString());
    } finally {
      setIsRefreshingAll(false);
    }
  };

  const activeModalReport = React.useMemo(
    () => parsedReports.find((r) => r.id === activeModalId) || null,
    [parsedReports, activeModalId]
  );

  const getStatusPillClass = (displayStatus: ParsedValidationReport['displayStatus']) => {
    if (displayStatus === 'Successful') {
      return 'bg-emerald-50 text-emerald-700 border border-emerald-200';
    }
    if (displayStatus === 'Failed') {
      return 'bg-rose-50 text-rose-700 border border-rose-200';
    }
    if (displayStatus === 'new') {
      return 'bg-blue-50 text-[#2563eb] border border-blue-200';
    }
    return 'bg-amber-50 text-amber-700 border border-amber-200';
  };

  return (
    <div className="space-y-4">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-base font-extrabold text-gray-900">
            Validation Report History
          </h3>
          <p className="text-xs text-gray-500 mt-0.5">
            Live status stream from NIMC provider{lastSyncedAt ? ` • Updated ${lastSyncedAt}` : ''}
          </p>
        </div>

        <button
          type="button"
          onClick={handleManualRefreshAll}
          disabled={isRefreshingAll}
          className="inline-flex items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-3 py-1.5 text-xs font-bold text-gray-700 hover:bg-gray-50 shadow-2xs transition-colors cursor-pointer disabled:opacity-60"
        >
          {isRefreshingAll ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin text-[#2563eb]" />
          ) : (
            <RefreshCw className="h-3.5 w-3.5 text-[#2563eb]" />
          )}
          <span>Sync Reports</span>
        </button>
      </div>

      {/* Stacked Report Cards matching Screenshot 2 */}
      {parsedReports.length === 0 ? (
        <div className="rounded-2xl border border-gray-200 bg-white p-8 text-center text-xs text-gray-500 italic shadow-2xs">
          No validation requests logged yet.
        </div>
      ) : (
        <div className="space-y-3.5">
          {parsedReports.map((report) => {
            const isCardChecking = !!checkingIds[report.id];
            return (
              <div
                key={report.id}
                className="rounded-2xl border border-gray-200 bg-white p-4 sm:p-5 shadow-xs hover:shadow-md transition-all"
              >
                {/* Top Row: NIN + Reason/Timestamp (left) & Status Pill (right) */}
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-sm sm:text-base font-extrabold font-mono text-gray-900 tracking-wide truncate">
                      {report.nin || report.reference || '—'}
                    </div>
                    <div className="text-xs text-gray-500 mt-0.5 flex items-center flex-wrap gap-1.5">
                      <span>{report.reason}</span>
                      {report.timestamp && (
                        <>
                          <span aria-hidden="true">•</span>
                          <span className="font-mono">{report.timestamp}</span>
                        </>
                      )}
                    </div>
                  </div>

                  <span
                    className={`shrink-0 inline-flex items-center rounded-full px-3 py-1 text-xs font-bold ${getStatusPillClass(
                      report.displayStatus
                    )}`}
                  >
                    {report.displayStatus}
                  </span>
                </div>

                {/* Middle: Centered Citizen Photo (rendered only when returned by provider) */}
                {report.photo && (
                  <div className="flex justify-center my-4">
                    <div className="h-20 w-20 sm:h-24 sm:w-24 rounded-xl overflow-hidden border border-gray-200 bg-gray-50 shadow-2xs">
                      <img
                        src={report.photo}
                        alt={report.reply || report.nin}
                        className="h-full w-full object-cover object-center"
                      />
                    </div>
                  </div>
                )}

                {/* Lower Details: Citizen Reply + Provider Tracking ID (only when present) */}
                {(report.reply || report.trackingId) && (
                  <div className="space-y-1 text-xs sm:text-sm mt-3">
                    {report.reply && (
                      <div className="font-semibold text-gray-800 break-words">
                        {report.reply}
                      </div>
                    )}
                    {report.trackingId && (
                      <div className="text-xs text-gray-500 break-all">
                        Tracking ID:{' '}
                        <span className="font-mono font-semibold text-gray-800">
                          {report.trackingId}
                        </span>
                      </div>
                    )}
                  </div>
                )}

                {/* Bottom Divider + Green "View Reply" Button */}
                <div className="mt-4 pt-3 border-t border-gray-100 flex items-center justify-end">
                  <button
                    type="button"
                    onClick={() => handleOpenReplyModal(report)}
                    className="inline-flex items-center gap-2 rounded-xl bg-[#008751] hover:bg-[#007043] px-4 py-2 text-xs sm:text-sm font-bold text-white shadow-xs transition-all active:scale-95 cursor-pointer"
                  >
                    {isCardChecking ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                    <span>View Reply</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Validation Response Modal matching Screenshot 1 */}
      <ValidationResponseModal
        isOpen={!!activeModalId}
        report={activeModalReport}
        isRefreshing={activeModalReport ? !!checkingIds[activeModalReport.id] : false}
        onRefresh={() => activeModalReport && syncRecordStatus(activeModalReport, false)}
        onClose={() => setActiveModalId(null)}
      />
    </div>
  );
}
