'use client';

import * as React from 'react';
import Link from 'next/link';
import { useAppSelector } from '@/redux/hooks';
import {
  Download,
  RotateCcw,
  CheckCircle2,
  Clock,
  Calendar,
  CreditCard,
  FileText,
  Loader2,
  AlertCircle,
  RefreshCw,
  User,
  ShieldCheck,
  Eye,
  Printer,
  AlertTriangle,
  ArrowRight,
  Send,
  Zap,
} from 'lucide-react';
import { supabase } from '@/lib/supabase/client';
import { downloadSlipDirectly } from '@/lib/downloadSlipPdf';
import { extractCitizenDetails, generateClientSideSlipPdf, getSelectedSlipType } from '@/lib/clientSlipGenerator';

export interface PersonalizationRecord {
  id: string;
  user_id: string;
  user_email?: string;
  service_type: string;
  query_value: string; // Tracking ID
  first_name?: string | null;
  middle_name?: string | null;
  last_name?: string | null;
  gender?: string | null;
  date_of_birth?: string | null;
  nin?: string | null;
  amount_charged?: number;
  status: string;
  created_at: string;
  reference?: string | null;
  reply?: string | null;
  download_url?: string | null;
  photo_data?: string | null;
}

interface PersonalizationSlipCardsProps {
  items: PersonalizationRecord[];
  onRefresh: () => Promise<any> | any;
  isAdmin?: boolean;
}

export function PersonalizationSlipCards({
  items,
  onRefresh,
  isAdmin,
}: PersonalizationSlipCardsProps) {
  const currentUser = useAppSelector((state) => state.auth.currentUser);
  const [checkingIds, setCheckingIds] = React.useState<Record<string, boolean>>({});
  const [downloadingIds, setDownloadingIds] = React.useState<Record<string, string>>({});
  const [isRefreshingAll, setIsRefreshingAll] = React.useState(false);
  const [feedbackMsg, setFeedbackMsg] = React.useState<{ id: string; msg: string; isError?: boolean } | null>(null);
  
  // Local cache of updated records so realtime changes show immediately without waiting for full page reload
  const [realtimeOverrides, setRealtimeOverrides] = React.useState<Record<string, Partial<PersonalizationRecord>>>({});
  const [lastSyncedAt, setLastSyncedAt] = React.useState<string | null>(null);

  // Track which completed cards already had a one-time photo hydration attempt this session
  const photoHydratedRef = React.useRef<Set<string>>(new Set());
  const pollCursorRef = React.useRef<number>(0);

  // Enforce client isolation so non-admins only see records belonging to their account
  const visibleItems = React.useMemo(() => {
    if (isAdmin) return items;
    return items.filter(
      (r) =>
        (currentUser?.id && r.user_id === currentUser.id) ||
        (currentUser?.email && (r.user_email || '').toLowerCase().trim() === (currentUser.email || '').toLowerCase().trim())
    );
  }, [items, isAdmin, currentUser?.id, currentUser?.email]);

  const visibleItemsRef = React.useRef<PersonalizationRecord[]>([]);
  const overridesRef = React.useRef<Record<string, Partial<PersonalizationRecord>>>({});
  const inFlightRef = React.useRef<Set<string>>(new Set());

  React.useEffect(() => {
    visibleItemsRef.current = visibleItems;
  }, [visibleItems]);

  React.useEffect(() => {
    overridesRef.current = realtimeOverrides;
  }, [realtimeOverrides]);

  const isRecordNeedsLiveSync = (row: PersonalizationRecord, override: Partial<PersonalizationRecord>) => {
    const st = String(override.status || row.status || 'pending').toLowerCase();
    const rep = String(override.reply || row.reply || '').toLowerCase();
    const dlUrl = override.download_url || row.download_url;
    if (st === 'failed' || st === 'ipe' || /\b(ipe|abis)\b/i.test(rep)) return false;
    // Still active if pending/new/processing OR if previously marked completed without a download_url (or still says processing)
    const hasCompletedSlip = (st === 'completed' || st === 'successful' || st === 'cleared') && !!dlUrl && !/\b(processing|awaiting)\b/i.test(rep);
    return !hasCompletedSlip;
  };

  // 1. REALTIME AUTO-FETCHER & SEQUENTIAL ACTIVE POLLING:
  // Polls non-terminal / unverified-completion records gently (at most 2 at a time every 15s)
  // so we never overload the upstream gateway, plus one-time photo hydration for completed cards.
  React.useEffect(() => {
    let cancelled = false;

    const pollActiveRecords = async () => {
      if (cancelled) return;
      const currentItems = visibleItemsRef.current || [];
      const currentOverrides = overridesRef.current || {};
      if (currentItems.length === 0) return;

      const activeRecords = currentItems.filter((row) => {
        const override = currentOverrides[row.id] || {};
        const tid = row.query_value || row.reference;
        return !!tid && !inFlightRef.current.has(row.id) && isRecordNeedsLiveSync(row, override);
      });

      const needsOneTimePhoto = currentItems.filter((row) => {
        const override = currentOverrides[row.id] || {};
        const tid = row.query_value || row.reference;
        const hasPhoto = !!(override.photo_data || row.photo_data);
        return (
          !!tid &&
          !hasPhoto &&
          !photoHydratedRef.current.has(row.id) &&
          !inFlightRef.current.has(row.id) &&
          !isRecordNeedsLiveSync(row, override)
        );
      });

      const batch: PersonalizationRecord[] = [];
      if (activeRecords.length > 0) {
        const count = Math.min(3, activeRecords.length);
        for (let i = 0; i < count; i++) {
          const idx = (pollCursorRef.current + i) % activeRecords.length;
          batch.push(activeRecords[idx]);
        }
        pollCursorRef.current = (pollCursorRef.current + count) % activeRecords.length;
      }

      for (const rec of needsOneTimePhoto.slice(0, 1)) {
        photoHydratedRef.current.add(rec.id);
        batch.push(rec);
      }

      for (const record of batch) {
        if (cancelled) break;
        await handleCheckStatus(record.query_value || record.reference || '', record.id, true);
      }
    };

    const initialTimer = setTimeout(pollActiveRecords, 1200);
    const intervalTimer = setInterval(pollActiveRecords, 15000);
    return () => {
      cancelled = true;
      clearTimeout(initialTimer);
      clearInterval(intervalTimer);
    };
  }, []);

  // Re-trigger immediate check ONLY when brand-new active IDs appear
  const activeIdsKey = React.useMemo(
    () =>
      visibleItems
        .filter((i) => !['completed', 'successful', 'cleared', 'failed', 'ipe'].includes(String(i.status || '').toLowerCase()) || ((i.status === 'completed' || i.status === 'successful') && !i.download_url))
        .map((i) => i.id)
        .slice(0, 10)
        .join(','),
    [visibleItems]
  );
  const seenActiveKeyRef = React.useRef<string>('');
  React.useEffect(() => {
    if (!activeIdsKey || activeIdsKey === seenActiveKeyRef.current) return;
    seenActiveKeyRef.current = activeIdsKey;
    const t = setTimeout(async () => {
      const currentItems = visibleItemsRef.current || [];
      const currentOverrides = overridesRef.current || {};
      const freshActive = currentItems.filter((row) => {
        const override = currentOverrides[row.id] || {};
        const tid = row.query_value || row.reference;
        return !!tid && !inFlightRef.current.has(row.id) && isRecordNeedsLiveSync(row, override);
      });
      for (const rec of freshActive.slice(0, 2)) {
        await handleCheckStatus(rec.query_value || rec.reference || '', rec.id, true);
      }
    }, 500);
    return () => clearTimeout(t);
  }, [activeIdsKey]);

  const handleCheckStatus = async (trackingId: string, recordId: string, isSilent = false) => {
    if (!trackingId) return;
    if (inFlightRef.current.has(recordId)) return;
    inFlightRef.current.add(recordId);

    if (!isSilent) {
      setCheckingIds((prev) => ({ ...prev, [recordId]: true }));
      setFeedbackMsg(null);
    }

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
        body: JSON.stringify({ tracking_id: trackingId }),
      });

      const result = await resp.json();

      if (result && result.status) {
        const cData = result.data || {};
        const newDlUrl = result.download_url || result.pdf_url || cData.download_url || undefined;
        const newStatus = String(result.status).toLowerCase();
        const newReply = result.reply || result.message || undefined;

        setLastSyncedAt(new Date().toLocaleTimeString());

        // Apply realtime override immediately to the card (backend already persisted to Supabase)
        setRealtimeOverrides((prev) => ({
          ...prev,
          [recordId]: {
            status: newStatus,
            first_name: cData.firstName || prev[recordId]?.first_name,
            middle_name: cData.middleName || prev[recordId]?.middle_name,
            last_name: cData.lastName || prev[recordId]?.last_name,
            date_of_birth: cData.dateOfBirth || prev[recordId]?.date_of_birth,
            gender: cData.gender || prev[recordId]?.gender,
            photo_data: cData.photo || prev[recordId]?.photo_data,
            reply: newReply,
            download_url: newDlUrl || prev[recordId]?.download_url,
          },
        }));

        if (!isSilent) {
          setFeedbackMsg(null);
        }
      } else if (!isSilent) {
        setFeedbackMsg({
          id: recordId,
          msg: result?.error || result?.message || 'In progress on NIMC gateway. Please check again shortly.',
          isError: true,
        });
      }

      if (!isSilent) {
        await onRefresh();
      }
    } catch (err: any) {
      if (!isSilent) {
        setFeedbackMsg({
          id: recordId,
          msg: err.message || 'Network error checking provider status.',
          isError: true,
        });
      }
    } finally {
      inFlightRef.current.delete(recordId);
      if (!isSilent) {
        setCheckingIds((prev) => ({ ...prev, [recordId]: false }));
      }
    }
  };

  const handleDirectDownload = async (
    row: PersonalizationRecord,
    existingLink: string | null,
    slipType?: string
  ) => {
    const override = realtimeOverrides[row.id] || {};
    let effectiveRow: PersonalizationRecord & Record<string, any> = { ...row, ...override };

    const resolvedType = (slipType ? slipType.toUpperCase() : getSelectedSlipType(effectiveRow)) as 'PREMIUM' | 'STANDARD' | 'REGULAR';
    const chosenType = resolvedType === 'REGULAR' ? 'REGULAR' : resolvedType === 'STANDARD' ? 'STANDARD' : 'PREMIUM';

    setDownloadingIds((prev) => ({ ...prev, [row.id]: chosenType }));

    try {
      const rawTracking = effectiveRow.query_value || effectiveRow.reference || '';

      // If passport photo or provider download_url isn't cached locally yet, query free status endpoint first
      // so the downloaded slip ALWAYS includes the citizen's passport photo and official link.
      if (rawTracking && (!effectiveRow.photo_data || !(existingLink || effectiveRow.download_url))) {
        setDownloadingIds((prev) => ({ ...prev, [row.id]: 'Fetching Photo...' }));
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
            const stJson = await stResp.json();
            const cData = stJson?.data || {};
            const hydratedPatch: Partial<PersonalizationRecord> = {
              status: stJson.status || effectiveRow.status,
              first_name: cData.firstName || effectiveRow.first_name,
              middle_name: cData.middleName || effectiveRow.middle_name,
              last_name: cData.lastName || effectiveRow.last_name,
              date_of_birth: cData.dateOfBirth || effectiveRow.date_of_birth,
              gender: cData.gender || effectiveRow.gender,
              photo_data: cData.photo || effectiveRow.photo_data,
              download_url: stJson.download_url || stJson.pdf_url || cData.download_url || effectiveRow.download_url,
              reply: stJson.reply || stJson.message || effectiveRow.reply,
            };
            effectiveRow = { ...effectiveRow, ...hydratedPatch };
            setRealtimeOverrides((prev) => ({
              ...prev,
              [row.id]: { ...prev[row.id], ...hydratedPatch },
            }));
          }
        } catch (hydrateErr) {
          console.warn('Pre-download photo hydration skipped:', hydrateErr);
        }
      }

      const details = extractCitizenDetails(effectiveRow);
      const tracking = (details.trackingId || rawTracking || 'slip').replace(/[^a-zA-Z0-9]/g, '_');
      const surname = (details.lastName || '').trim().replace(/[^a-zA-Z0-9]/g, '_');
      const firstname = (details.firstName || '').trim().replace(/[^a-zA-Z0-9]/g, '_');
      const namePrefix = [surname, firstname].filter(Boolean).join('_') || 'Citizen';
      const fileName = `${namePrefix}_${chosenType}_Slip_${tracking}.pdf`;

      // 1. Prefer the authentic provider slip via /api/download-pdf (includes official embedded passport photo & layout).
      // 2. Falls back to vector client-side generator (with hydrated photo_data) only if the provider link is unavailable.
      let dlUrl = effectiveRow.download_url || existingLink || undefined;
      if (dlUrl && !dlUrl.includes('filename=')) {
        dlUrl += `${dlUrl.includes('?') ? '&' : '?'}filename=${encodeURIComponent(fileName)}`;
      }
      if (dlUrl && !dlUrl.includes('tracking_id=') && tracking) {
        dlUrl += `${dlUrl.includes('?') ? '&' : '?'}tracking_id=${encodeURIComponent(tracking)}`;
      }

      await downloadSlipDirectly({
        downloadUrl: dlUrl,
        fileName,
        trackingId: tracking,
        citizenData: effectiveRow,
        slipType: chosenType,
        onStatusChange: (status) => {
          setDownloadingIds((prev) => ({ ...prev, [row.id]: status }));
        },
      });
    } catch (err: any) {
      console.warn('Direct PDF download error:', err);
      setFeedbackMsg({
        id: row.id,
        msg: 'Slip download error: ' + (err.message || 'Please try again.'),
        isError: true,
      });
    } finally {
      setDownloadingIds((prev) => {
        const next = { ...prev };
        delete next[row.id];
        return next;
      });
    }
  };

  const handleOpenPrintPreview = (row: PersonalizationRecord) => {
    const override = realtimeOverrides[row.id] || {};
    const effectiveRow = { ...row, ...override };
    const tracking = effectiveRow.query_value || effectiveRow.reference || '';
    const rawUrl = effectiveRow.download_url;

    if (rawUrl) {
      const urlToOpen = rawUrl.startsWith('/api/download-pdf')
        ? `${rawUrl}&tracking_id=${encodeURIComponent(tracking)}`
        : `/api/download-pdf?url=${encodeURIComponent(rawUrl)}&tracking_id=${encodeURIComponent(tracking)}`;
      window.open(urlToOpen, '_blank', 'noopener,noreferrer');
    } else {
      handleCheckStatus(tracking, row.id);
    }
  };

  const handleRefreshAll = async () => {
    setIsRefreshingAll(true);
    setFeedbackMsg(null);
    try {
      const targetItems = visibleItems.filter((i) => {
        const override = realtimeOverrides[i.id] || {};
        return isRecordNeedsLiveSync(i, override) || !i.photo_data;
      });

      const list = targetItems.slice(0, 12);
      for (let i = 0; i < list.length; i += 4) {
        const chunk = list.slice(i, i + 4);
        await Promise.allSettled(
          chunk.map((item) => {
            const tid = item.query_value || item.reference;
            return tid ? handleCheckStatus(tid, item.id, true) : Promise.resolve();
          })
        );
      }

      await onRefresh();
    } catch (e) {
      console.warn('Refresh all error:', e);
    } finally {
      setIsRefreshingAll(false);
    }
  };

  if (!items || items.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-gray-300 bg-gray-50/70 p-8 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-sky-50 text-sky-600 mb-3">
          <FileText className="h-6 w-6" />
        </div>
        <h4 className="text-sm font-bold text-gray-800">No Personalization Requests Yet</h4>
        <p className="text-xs text-gray-500 mt-1 max-w-sm mx-auto">
          When you submit a 15-character NIMC tracking ID above, your personalized identity record and high-resolution downloadable slip will appear here in realtime.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3.5">
      {/* Header bar with counter & Refresh All button */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-1">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm sm:text-base font-extrabold text-gray-900 flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-[#008751]" />
              Personalization Results &amp; Realtime Slips
            </h3>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
              Live Provider Stream{lastSyncedAt ? ` • ${lastSyncedAt}` : ''}
            </span>
          </div>
          <p className="text-[11px] text-gray-500">
            {isAdmin ? "All customers' personalization slips and live provider reports." : 'Your personalization slips and verified identity results.'}
          </p>
        </div>
        <button
          onClick={handleRefreshAll}
          disabled={isRefreshingAll}
          className="inline-flex items-center gap-1.5 self-start sm:self-auto rounded-xl border border-gray-200 bg-white px-3 py-1.5 text-xs font-bold text-gray-700 hover:border-sky-500 hover:text-sky-600 shadow-2xs transition-all disabled:opacity-50 cursor-pointer"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${isRefreshingAll ? 'animate-spin text-sky-600' : ''}`} />
          {isRefreshingAll ? 'Querying NIMC Gateway...' : 'Refresh All Slips'}
        </button>
      </div>

      {/* Cards Feed (Matching Screenshot Style) */}
      <div className="grid grid-cols-1 gap-3 sm:gap-4">
        {visibleItems.map((row) => {
          const override = realtimeOverrides[row.id] || {};
          const effectiveRow = { ...row, ...override };

          const isCheckingThis = !!checkingIds[row.id];
          const details = extractCitizenDetails(effectiveRow);

          const replyText = String(effectiveRow.reply || '');
          const statusText = String(effectiveRow.status || '');

          const statusLower = String(effectiveRow.status || 'pending').toLowerCase();
          const hasValidResult = !!effectiveRow.download_url || !!(effectiveRow.first_name || details.nin);
          const replyIndicatesQueue = /\b(being processed|awaiting processing|request received and processing)\b/i.test(replyText);

          const isAbis =
            /\b(ready\s*for\s*abis|abis)\b/i.test(replyText) ||
            /\b(ready\s*for\s*abis|abis)\b/i.test(statusText);

          const isIpe =
            isAbis ||
            statusLower === 'ipe' ||
            /\b(ipe|invalid\s*phone|clearance\s*required|requires\s*ipe)\b/i.test(replyText);

          const isCompleted =
            !isIpe &&
            ((statusLower === 'completed' || statusLower === 'successful' || statusLower === 'cleared') && (hasValidResult || !replyIndicatesQueue) ||
              !!effectiveRow.download_url ||
              !!details.nin);

          const isPending =
            !isIpe &&
            !isCompleted &&
            (statusLower === 'pending' || statusLower === 'new' || statusLower === 'submitted' || statusLower === 'queued');

          const isProcessing =
            !isIpe &&
            !isCompleted &&
            !isPending &&
            (statusLower === 'processing' || statusLower === 'in_progress' || statusLower === 'in-progress' || replyIndicatesQueue);

          const isFailed =
            !isIpe &&
            !isCompleted &&
            !isPending &&
            !isProcessing &&
            statusLower === 'failed';

          const displayName = details.fullName && details.fullName !== 'VERIFIED CITIZEN'
            ? details.fullName
            : (effectiveRow.query_value ? `NIMC TRACKING #${effectiveRow.query_value}` : 'NIMC IDENTITY RECORD');

          const formattedDate = effectiveRow.created_at
            ? new Date(effectiveRow.created_at).toISOString().replace('T', ' ').substring(0, 19)
            : '—';

          const downloadLink = effectiveRow.download_url
            ? (effectiveRow.download_url.startsWith('/api/download-pdf')
                ? effectiveRow.download_url
                : `/api/download-pdf?url=${encodeURIComponent(effectiveRow.download_url)}&tracking_id=${encodeURIComponent(effectiveRow.query_value || '')}&filename=Personalized_NIN_Slip_${effectiveRow.query_value || 'slip'}.pdf`)
            : null;

          return (
            <div
              key={row.id}
              className="group relative overflow-hidden rounded-2xl border border-[#1e293b] bg-[#0c1527] p-4 sm:p-5 text-white shadow-md transition-all hover:border-[#38bdf8]/40 hover:shadow-lg"
            >
              <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
                {/* Left: Avatar + Details */}
                <div className="flex items-start sm:items-center gap-3.5 sm:gap-4 min-w-0 flex-1">
                  {/* Photo / Avatar */}
                  <div className="relative flex h-14 w-14 sm:h-16 sm:w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-700 bg-slate-800/80 shadow-inner">
                    {effectiveRow.photo_data ? (
                      <img
                        src={effectiveRow.photo_data.startsWith('data:') ? effectiveRow.photo_data : `data:image/jpeg;base64,${effectiveRow.photo_data}`}
                        alt={displayName}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-slate-700 to-slate-900 text-slate-300 font-extrabold text-lg sm:text-xl uppercase">
                        {displayName ? displayName.charAt(0) : <User className="h-7 w-7 text-slate-400" />}
                      </div>
                    )}
                  </div>

                  {/* Text Details */}
                  <div className="min-w-0 flex-1 space-y-1">
                    {/* Name + Status Badge */}
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-black text-sm sm:text-base text-white tracking-wide uppercase truncate max-w-[280px] sm:max-w-md" title={displayName}>
                        {displayName}
                      </span>

                      {isAbis ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/25 border border-amber-500/50 px-2.5 py-0.5 text-[10px] sm:text-[11px] font-black text-amber-300">
                          <Zap className="h-3 w-3 text-amber-400" /> READY FOR ABIS
                        </span>
                      ) : isIpe ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 border border-amber-500/40 px-2.5 py-0.5 text-[10px] sm:text-[11px] font-black text-amber-300">
                          <AlertTriangle className="h-3 w-3" /> IPE Required
                        </span>
                      ) : isCompleted ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2.5 py-0.5 text-[10px] sm:text-[11px] font-bold text-emerald-400">
                          <CheckCircle2 className="h-3 w-3" /> Successful
                        </span>
                      ) : isFailed ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/15 border border-rose-500/30 px-2.5 py-0.5 text-[10px] sm:text-[11px] font-bold text-rose-400">
                          <AlertCircle className="h-3 w-3" /> Failed
                        </span>
                      ) : isPending ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/20 border border-sky-500/40 px-2.5 py-0.5 text-[10px] sm:text-[11px] font-bold text-sky-300 animate-pulse">
                          <Clock className="h-3 w-3" /> Pending
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-blue-500/15 border border-blue-500/30 px-2.5 py-0.5 text-[10px] sm:text-[11px] font-bold text-blue-400">
                          <Loader2 className="h-3 w-3 animate-spin" /> Processing
                        </span>
                      )}
                    </div>

                    {/* Tracking ID Row */}
                    <div className="font-mono text-xs font-bold text-[#38bdf8] flex items-center gap-1">
                      <span>#</span> {effectiveRow.query_value || details.trackingId || '—'}
                    </div>

                    {/* Meta Row: Timestamp, DOB, NIN */}
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-0.5 text-[11px] text-slate-300 font-medium">
                      <span className="inline-flex items-center gap-1 text-slate-400">
                        <Clock className="h-3 w-3 text-slate-400" />
                        {formattedDate}
                      </span>
                      {(effectiveRow.date_of_birth || details.dateOfBirth) && (
                        <span className="inline-flex items-center gap-1 text-slate-300">
                          <Calendar className="h-3 w-3 text-amber-400" />
                          {effectiveRow.date_of_birth || details.dateOfBirth}
                        </span>
                      )}
                      {(effectiveRow.nin || details.nin) && (
                        <span className="inline-flex items-center gap-1 text-slate-200 font-mono font-bold">
                          <CreditCard className="h-3 w-3 text-emerald-400" />
                          {effectiveRow.nin || details.nin}
                        </span>
                      )}
                    </div>

                    {/* Live Gateway Report / Status Description */}
                    <div className="pt-1.5 space-y-1">
                      {isAbis ? (
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 rounded-xl bg-amber-500/15 border border-amber-500/40 p-2.5 text-xs text-amber-200">
                          <div className="flex items-start gap-2 min-w-0">
                            <Zap className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
                            <div className="min-w-0">
                              <span className="font-extrabold text-amber-300 block">Record Ready for ABIS</span>
                              <p className="text-[11px] text-amber-200/90 leading-tight">
                                {effectiveRow.reply || 'This enrollment record is Ready for ABIS and connected to Special IPE (Fee: ₦1,000).'}
                              </p>
                            </div>
                          </div>
                          <Link
                            href={`/ipe/?tracking_id=${encodeURIComponent(effectiveRow.query_value || details.trackingId || '')}&session=special&category=READY+FOR+ABIS`}
                            className="inline-flex items-center justify-center gap-1 rounded-lg bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 font-black px-3 py-1.5 text-xs uppercase tracking-wider shrink-0 transition-colors shadow-xs"
                          >
                            <span>Special IPE</span>
                            <ArrowRight className="h-3.5 w-3.5" />
                          </Link>
                        </div>
                      ) : isIpe ? (
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 rounded-xl bg-amber-500/15 border border-amber-500/35 p-2.5 text-xs text-amber-200">
                          <div className="flex items-start gap-2 min-w-0">
                            <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
                            <div className="min-w-0">
                              <span className="font-extrabold text-amber-300 block">IPE Clearance Required</span>
                              <p className="text-[11px] text-amber-200/90 leading-tight">
                                {effectiveRow.reply || 'This enrollment record requires Standard IPE Clearance to proceed.'}
                              </p>
                            </div>
                          </div>
                          <Link
                            href={`/ipe/?tracking_id=${encodeURIComponent(effectiveRow.query_value || details.trackingId || '')}&session=standard&category=Standard+IPE`}
                            className="inline-flex items-center justify-center gap-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-black px-3 py-1.5 text-xs uppercase tracking-wider shrink-0 transition-colors shadow-xs"
                          >
                            <span>Send for IPE</span>
                            <ArrowRight className="h-3.5 w-3.5" />
                          </Link>
                        </div>
                      ) : isFailed ? (
                        <div className="flex items-start gap-1.5 text-[11px] font-medium text-rose-400">
                          <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                          <span>{effectiveRow.reply || 'Personalization request failed. Please check tracking ID.'}</span>
                        </div>
                      ) : isCompleted ? (
                        <div className="flex items-start gap-1.5 text-[11px] font-medium text-emerald-400">
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 mt-0.5 text-emerald-400" />
                          <span>{effectiveRow.reply || 'Personalization completed successfully. Slip ready for download.'}</span>
                        </div>
                      ) : isPending ? (
                        <div className="flex items-start gap-1.5 text-[11px] font-medium text-sky-300">
                          <Clock className="h-3.5 w-3.5 shrink-0 mt-0.5 text-sky-400 animate-pulse" />
                          <span>{effectiveRow.reply || 'Personalization request is pending in queue...'}</span>
                        </div>
                      ) : (
                        <div className="flex items-start gap-1.5 text-[11px] font-medium text-blue-300">
                          <Loader2 className="h-3.5 w-3.5 shrink-0 mt-0.5 text-blue-400 animate-spin" />
                          <span>{effectiveRow.reply || 'Personalization is being processed live with the NIMC gateway...'}</span>
                        </div>
                      )}

                      {feedbackMsg && feedbackMsg.id === row.id && feedbackMsg.msg && (
                        <div className={`text-[11px] font-bold ${feedbackMsg.isError ? 'text-rose-400' : 'text-emerald-300'}`}>
                          {feedbackMsg.msg}
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Right: SLIP ON Badge (only when completed) + Action Buttons */}
                <div className="flex flex-row md:flex-col items-center md:items-end justify-between md:justify-center w-full md:w-auto gap-2.5 pt-2 md:pt-0 border-t border-slate-800 md:border-t-0 shrink-0">
                  {isCompleted && (
                    <span className="inline-flex items-center gap-1 rounded-md bg-white text-[#0f172a] px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider shadow-xs">
                      <FileText className="h-3 w-3 text-sky-600" /> SLIP ON
                    </span>
                  )}

                  {/* Action Buttons: DOWNLOAD PREMIUM & REGULAR / SEND FOR IPE / CHECK STATUS */}
                  {isAbis ? (
                    <Link
                      href={`/ipe/?tracking_id=${encodeURIComponent(effectiveRow.query_value || details.trackingId || '')}&session=special&category=READY+FOR+ABIS`}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 px-4 py-2.5 text-xs font-black uppercase tracking-wider shadow-md shadow-amber-500/20 transition-all cursor-pointer"
                    >
                      <Zap className="h-3.5 w-3.5" />
                      <span>Special IPE (ABIS)</span>
                    </Link>
                  ) : isIpe ? (
                    <Link
                      href={`/ipe/?tracking_id=${encodeURIComponent(effectiveRow.query_value || details.trackingId || '')}&session=standard&category=Standard+IPE`}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 px-4 py-2.5 text-xs font-black uppercase tracking-wider shadow-md shadow-amber-500/20 transition-all cursor-pointer"
                    >
                      <Send className="h-3.5 w-3.5" />
                      <span>Send for IPE</span>
                    </Link>
                  ) : isCompleted ? (
                    <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                      {(() => {
                        const selectedType = getSelectedSlipType(effectiveRow);

                        if (selectedType === 'STANDARD') {
                          return (
                            <button
                              type="button"
                              onClick={() => handleDirectDownload(row, downloadLink, 'STANDARD')}
                              disabled={!!downloadingIds[row.id]}
                              title="Download Standard Wallet ID-1 Card"
                              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-500/50 bg-emerald-600 hover:bg-emerald-500 text-white px-3 sm:px-4 py-2 text-xs font-black uppercase tracking-wider shadow-md shadow-emerald-600/25 transition-all transform active:scale-95 disabled:opacity-70 cursor-pointer"
                            >
                              {downloadingIds[row.id] === 'STANDARD' ? (
                                <>
                                  <Loader2 className="h-3.5 w-3.5 animate-spin text-white" />
                                  <span>DOWNLOADING...</span>
                                </>
                              ) : (
                                <>
                                  <Download className="h-3.5 w-3.5" />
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
                              onClick={() => handleDirectDownload(row, downloadLink, 'REGULAR')}
                              disabled={!!downloadingIds[row.id]}
                              title="Download Official Regular A4 NIMC Enrollment Slip"
                              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-600 bg-slate-700 hover:bg-slate-600 text-white px-3 sm:px-4 py-2 text-xs font-black uppercase tracking-wider shadow-md shadow-slate-700/25 transition-all transform active:scale-95 disabled:opacity-70 cursor-pointer"
                            >
                              {downloadingIds[row.id] === 'REGULAR' ? (
                                <>
                                  <Loader2 className="h-3.5 w-3.5 animate-spin text-white" />
                                  <span>DOWNLOADING...</span>
                                </>
                              ) : (
                                <>
                                  <Download className="h-3.5 w-3.5" />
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
                            onClick={() => handleDirectDownload(row, downloadLink, 'PREMIUM')}
                            disabled={!!downloadingIds[row.id]}
                            title="Download High-Resolution Authentic Premium NIN Slip"
                            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-sky-600 to-blue-700 hover:from-sky-500 hover:to-blue-600 text-white px-3 sm:px-4 py-2 text-xs font-black uppercase tracking-wider shadow-md shadow-sky-500/25 transition-all transform active:scale-95 disabled:opacity-70 cursor-pointer"
                          >
                            {downloadingIds[row.id] === 'PREMIUM' ? (
                              <>
                                <Loader2 className="h-3.5 w-3.5 animate-spin text-white" />
                                <span>DOWNLOADING...</span>
                              </>
                            ) : (
                              <>
                                <Download className="h-3.5 w-3.5" />
                                <span>DOWNLOAD PREMIUM SLIP</span>
                              </>
                            )}
                          </button>
                        );
                      })()}
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleCheckStatus(effectiveRow.query_value || effectiveRow.reference || '', row.id)}
                      disabled={isCheckingThis}
                      className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-sky-600 to-blue-700 hover:from-sky-500 hover:to-blue-600 text-white px-4 py-2 text-xs font-bold uppercase tracking-wider shadow-xs transition-all disabled:opacity-50 cursor-pointer"
                    >
                      {isCheckingThis ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" /> Fetching Live Report...
                        </>
                      ) : (
                        <>
                          <RotateCcw className="h-3.5 w-3.5" /> Check Status &amp; Get Slip
                        </>
                      )}
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
