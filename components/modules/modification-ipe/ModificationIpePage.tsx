'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  FileSignature,
  ArrowLeft,
  CheckCircle2,
  AlertCircle,
  Clock,
  RefreshCw,
  Search,
  Copy,
  Check,
  ShieldCheck,
  FileText,
  Zap,
} from 'lucide-react';
import { Card } from '@/components/ui/atoms/Card';
import { Button } from '@/components/ui/atoms/Button';
import { Badge } from '@/components/ui/atoms/Badge';
import { Input } from '@/components/ui/atoms/Input';
import { ContentWidthContainer } from '@/components/ui/molecules/ContentWidthContainer';
import { useAppSelector, useAppDispatch } from '@/redux/hooks';
import { updateWalletBalance } from '@/redux/slices/authSlice';
import { formatMoney } from '@/helpers/format/formatMoney';
import { supabase } from '@/lib/supabase/client';

const MODIFICATION_TYPES = [
  { value: 'Date of Birth', label: 'Date of Birth' },
  { value: 'Name', label: 'Change of Name' },
  { value: 'Address', label: 'Change of Address' },
  { value: 'Phone', label: 'Change of Phone Number' },
] as const;

interface StatusResult {
  tracking_id: string;
  status: string;
  reference?: string;
  message?: string;
  type?: string;
}

export function ModificationIpePage() {
  const dispatch = useAppDispatch();
  const currentUser = useAppSelector((state) => state.auth.currentUser);

  // Form State
  const [trackingId, setTrackingId] = React.useState('');
  const [modType, setModType] = React.useState('Date of Birth');
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [submitMsg, setSubmitMsg] = React.useState<{
    type: 'success' | 'error' | 'info';
    text: string;
    ref?: string;
  } | null>(null);

  // Standalone Status Lookup State
  const [checkId, setCheckId] = React.useState('');
  const [isChecking, setIsChecking] = React.useState(false);
  const [checkResult, setCheckResult] = React.useState<StatusResult | null>(null);
  const [checkError, setCheckError] = React.useState<string | null>(null);

  // History State
  const [historyRows, setHistoryRows] = React.useState<any[]>([]);
  const [isLoadingHistory, setIsLoadingHistory] = React.useState(false);
  const [activeCheckingRow, setActiveCheckingRow] = React.useState<string | null>(null);
  const [copiedText, setCopiedText] = React.useState<string | null>(null);

  const normalizedEmail = (currentUser?.email || '').toLowerCase().trim();
  const isAdmin =
    normalizedEmail === 'brinoekanem@gmail.com' || currentUser?.role === 'admin';
  const isOperator = currentUser?.role === 'operator';
  const isAgent = !isAdmin && (currentUser?.role === 'agent' || !isOperator);
  const cost = isAdmin ? 1500 : isAgent ? 2000 : 3000;
  const costDisplay = formatMoney(cost);

  const loadHistory = React.useCallback(async () => {
    if (!currentUser?.id && !currentUser?.email) return;
    setIsLoadingHistory(true);
    try {
      let query = supabase
        .from('verification_history')
        .select('*')
        .eq('service_type', 'modification_ipe')
        .order('created_at', { ascending: false })
        .limit(50);

      if (!isAdmin) {
        if (currentUser?.id && currentUser?.email) {
          query = query.or(`user_id.eq.${currentUser.id},user_email.eq.${currentUser.email}`);
        } else if (currentUser?.id) {
          query = query.eq('user_id', currentUser.id);
        } else if (currentUser?.email) {
          query = query.eq('user_email', currentUser.email);
        } else {
          setHistoryRows([]);
          setIsLoadingHistory(false);
          return;
        }
      }

      const { data, error } = await query;
      let rows = data || [];
      if (!error && rows) {
        if (!isAdmin) {
          rows = rows.filter((r: any) =>
            (currentUser?.id && r.user_id === currentUser.id) ||
            (currentUser?.email && (r.user_email || '').toLowerCase().trim() === (currentUser.email || '').toLowerCase().trim())
          );
        }
        setHistoryRows(rows);
      }
    } catch (err) {
      console.warn('History load warning:', err);
    } finally {
      setIsLoadingHistory(false);
    }
  }, [currentUser?.id, currentUser?.email, isAdmin]);

  React.useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  // Submit Modification IPE
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitMsg(null);

    const cleanId = trackingId.replace(/[^A-Za-z0-9]/g, '').trim().toUpperCase();
    if (!cleanId || cleanId.length !== 15) {
      setSubmitMsg({
        type: 'error',
        text: `Tracking ID must be exactly 15 characters (e.g. BTVX178050472NZ). You entered ${cleanId.length} character(s).`,
      });
      return;
    }

    setIsSubmitting(true);
    setSubmitMsg({ type: 'info', text: 'Submitting Modification IPE request...' });

    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const token = session?.access_token;

      const resp = await fetch('/api/modification-ipe', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          tracking_id: cleanId,
          type: modType,
        }),
      });

      const result = await resp.json();

      if (result.success) {
        if (result.new_balance !== undefined) {
          dispatch(updateWalletBalance(result.new_balance));
        }
        setSubmitMsg({
          type: 'success',
          text: `Modification IPE submitted successfully! Tracking ID: ${cleanId} [${modType}]`,
          ref: result.data?.reference || result.reference,
        });
        setTrackingId('');
        await loadHistory();
      } else {
        setSubmitMsg({
          type: 'error',
          text: result.error || 'Failed to submit Modification IPE request.',
        });
      }
    } catch (err: any) {
      setSubmitMsg({
        type: 'error',
        text: err.message || 'Network error submitting Modification IPE.',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  // Standalone Status Check
  const handleCheckStatus = async (targetId?: string) => {
    const idToLookup = (targetId || checkId).replace(/[^A-Za-z0-9]/g, '').trim().toUpperCase();
    if (!idToLookup || idToLookup.length !== 15) {
      setCheckError(`Tracking ID must be exactly 15 characters. Received: ${idToLookup.length}`);
      return;
    }

    setCheckError(null);
    setCheckResult(null);
    if (!targetId) setIsChecking(true);
    else setActiveCheckingRow(idToLookup);

    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const token = session?.access_token;

      const resp = await fetch('/api/modification-ipe-status', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          tracking_id: idToLookup,
        }),
      });

      const result = await resp.json();
      if (result.success) {
        const liveStatus =
          result.data?.status || result.status || (result.success ? 'Pending' : 'Unknown');
        const liveRef = result.data?.reference || result.reference || '—';
        const liveMsg = result.message || 'Status query completed.';

        setCheckResult({
          tracking_id: idToLookup,
          status: liveStatus,
          reference: liveRef,
          message: liveMsg,
          type: result.data?.type,
        });

        if (result.refund?.new_balance !== undefined) {
          dispatch(updateWalletBalance(result.refund.new_balance));
        }

        // Update local history table item while preserving extracted modification type
        setHistoryRows((prev) =>
          prev.map((r) => {
            if (r.query_value !== idToLookup) return r;
            const existingType = String(r.reply || '').match(/\[Type:\s*([^\]]+)\]/i)?.[1];
            const typeTag = result.data?.type || existingType;
            const updatedReply =
              typeTag && !liveMsg.includes('[Type:') ? `${liveMsg} [Type: ${typeTag}]` : liveMsg;
            return { ...r, status: String(liveStatus).toLowerCase(), reply: updatedReply };
          })
        );
      } else {
        setCheckError(result.error || 'Failed to retrieve status from gateway.');
      }
    } catch (err: any) {
      setCheckError(err.message || 'Network error querying status.');
    } finally {
      setIsChecking(false);
      setActiveCheckingRow(null);
    }
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text).then(() => {
      setCopiedText(text);
      setTimeout(() => setCopiedText(null), 2000);
    });
  };

  const getStatusBadge = (status: string) => {
    const s = String(status || '').toLowerCase();
    if (s.includes('succ') || s.includes('clear') || s.includes('comp')) {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-green-100 text-green-700">
          <CheckCircle2 className="h-3 w-3" /> {status}
        </span>
      );
    }
    if (s.includes('fail') || s.includes('rej')) {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-red-100 text-red-700">
          <AlertCircle className="h-3 w-3" /> {status}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-800">
        <Clock className="h-3 w-3 animate-pulse" /> {status || 'Pending'}
      </span>
    );
  };

  return (
    <ContentWidthContainer variant="wide" className="space-y-6">
      {/* ── Top Navigation & Title ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            href="/dashboard"
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-border bg-white text-gray-700 hover:bg-gray-50 transition-colors shadow-2xs"
          >
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-[#d97706] to-[#b45309] text-white shadow-sm shrink-0">
            <FileSignature className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-black text-gray-900 tracking-tight flex items-center gap-2">
              Modification IPE Clearance
            </h1>
            <p className="text-xs sm:text-sm text-gray-500">
              Submit and track NIMC modification clearance requests (15-character Tracking ID)
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Badge variant="outline" className="text-xs font-bold px-3 py-1 bg-white">
            Fee:{' '}
            <span className="text-[#008751] font-black ml-1">
              {costDisplay}
            </span>
          </Badge>
          <Badge
            variant="outline"
            className="text-xs font-semibold px-2.5 py-1 bg-[#fef3c7] text-[#92400e] border-[#fde68a]"
          >
            15-Char Tracking ID
          </Badge>
        </div>
      </div>

      {/* ── Main Action Forms (2 Columns) ── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 sm:gap-6 items-start">
        {/* 1. Submit Modification IPE Form */}
        <Card className="p-5 sm:p-6 border border-border bg-white rounded-2xl shadow-xs">
          <div className="flex items-center justify-between border-b border-gray-100 pb-3 mb-4">
            <div className="flex items-center gap-2">
              <span className="flex h-2.5 w-2.5 rounded-full bg-[#d97706]" />
              <h2 className="text-base font-bold text-gray-900">
                Submit Modification IPE
              </h2>
            </div>
            <span className="text-xs text-gray-500">
              Charge:{' '}
              <strong className="text-[#008751] font-bold">{costDisplay}</strong>
            </span>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <div className="flex justify-between items-center mb-1.5">
                <label className="text-xs font-bold uppercase tracking-wider text-gray-700">
                  15-Character Tracking ID
                </label>
                <span
                  className={`text-xs font-bold ${
                    trackingId.length === 15 ? 'text-[#008751]' : 'text-gray-400'
                  }`}
                >
                  {trackingId.length}/15
                </span>
              </div>
              <Input
                type="text"
                value={trackingId}
                onChange={(e) =>
                  setTrackingId(
                    e.target.value.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 15)
                  )
                }
                placeholder="e.g. BTVX178050472NZ"
                maxLength={15}
                required
                className="font-mono text-sm tracking-wider uppercase"
              />
              <p className="text-[11px] text-gray-500 mt-1">
                Enter the exact 15-character NIMC enrollment slip tracking ID.
              </p>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-gray-700 mb-1.5">
                Modification Type
              </label>
              <select
                value={modType}
                onChange={(e) => setModType(e.target.value)}
                className="w-full rounded-xl border border-gray-200 bg-white px-3.5 py-2.5 text-sm font-semibold text-gray-900 shadow-2xs focus:border-[#d97706] focus:outline-none focus:ring-2 focus:ring-[#d97706]/20"
              >
                {MODIFICATION_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>

            {submitMsg && (
              <div
                className={`p-3.5 rounded-xl border text-xs sm:text-sm font-medium flex items-start gap-2.5 ${
                  submitMsg.type === 'success'
                    ? 'bg-green-50 border-green-200 text-green-800'
                    : submitMsg.type === 'error'
                    ? 'bg-red-50 border-red-200 text-red-700'
                    : 'bg-blue-50 border-blue-200 text-blue-700'
                }`}
              >
                {submitMsg.type === 'success' ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-green-600" />
                ) : submitMsg.type === 'error' ? (
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-red-600" />
                ) : (
                  <RefreshCw className="h-4 w-4 shrink-0 mt-0.5 animate-spin text-blue-600" />
                )}
                <div className="flex-1">
                  <div>{submitMsg.text}</div>
                  {submitMsg.ref && (
                    <div className="mt-1 font-mono text-[11px] text-gray-600">
                      Reference: <strong>{submitMsg.ref}</strong>
                    </div>
                  )}
                </div>
              </div>
            )}

            <Button
              type="submit"
              disabled={isSubmitting || trackingId.length !== 15}
              className="w-full bg-[#d97706] hover:bg-[#b45309] text-white font-bold py-2.5 rounded-xl shadow-xs transition-all"
            >
              {isSubmitting ? (
                <>
                  <RefreshCw className="mr-2 h-4 w-4 animate-spin" /> Submitting...
                </>
              ) : (
                <>
                  <FileSignature className="mr-2 h-4 w-4" /> Submit Modification IPE ({costDisplay})
                </>
              )}
            </Button>
          </form>
        </Card>

        {/* 2. Check Modification IPE Status */}
        <Card className="p-5 sm:p-6 border border-border bg-white rounded-2xl shadow-xs">
          <div className="flex items-center justify-between border-b border-gray-100 pb-3 mb-4">
            <div className="flex items-center gap-2">
              <span className="flex h-2.5 w-2.5 rounded-full bg-[#008751]" />
              <h2 className="text-base font-bold text-gray-900">
                Check Modification IPE Status
              </h2>
            </div>
            <span className="text-xs font-semibold text-[#008751] bg-[#008751]/10 px-2 py-0.5 rounded-md">
              Free Query
            </span>
          </div>

          <div className="space-y-4">
            <div>
              <div className="flex justify-between items-center mb-1.5">
                <label className="text-xs font-bold uppercase tracking-wider text-gray-700">
                  Tracking ID to Check
                </label>
                <span
                  className={`text-xs font-bold ${
                    checkId.length === 15 ? 'text-[#008751]' : 'text-gray-400'
                  }`}
                >
                  {checkId.length}/15
                </span>
              </div>
              <div className="flex gap-2">
                <Input
                  type="text"
                  value={checkId}
                  onChange={(e) =>
                    setCheckId(
                      e.target.value.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 15)
                    )
                  }
                  placeholder="e.g. BTVX178050472NZ"
                  maxLength={15}
                  className="font-mono text-sm tracking-wider uppercase"
                />
                <Button
                  type="button"
                  onClick={() => handleCheckStatus()}
                  disabled={isChecking || checkId.length !== 15}
                  className="bg-[#008751] hover:bg-[#006e42] text-white font-bold shrink-0 rounded-xl"
                >
                  {isChecking ? (
                    <RefreshCw className="h-4 w-4 animate-spin" />
                  ) : (
                    <>
                      <Search className="mr-1.5 h-4 w-4" /> Check
                    </>
                  )}
                </Button>
              </div>
              <p className="text-[11px] text-gray-500 mt-1">
                Check live clearance status for your modification tracking ID.
              </p>
            </div>

            {checkError && (
              <div className="p-3.5 rounded-xl border border-red-200 bg-red-50 text-red-700 text-xs sm:text-sm flex items-start gap-2.5">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-red-600" />
                <span>{checkError}</span>
              </div>
            )}

            {checkResult && (
              <div className="rounded-xl border border-gray-200 bg-gray-50 p-4 space-y-3">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div className="font-mono font-bold text-sm text-gray-900">
                    {checkResult.tracking_id}
                  </div>
                  <div>{getStatusBadge(checkResult.status)}</div>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <span className="text-gray-500 block">Reference:</span>
                    <span className="font-mono font-semibold text-gray-800">
                      {checkResult.reference || '—'}
                    </span>
                  </div>
                  {checkResult.type && (
                    <div>
                      <span className="text-gray-500 block">Type:</span>
                      <span className="font-semibold text-gray-800">
                        {checkResult.type}
                      </span>
                    </div>
                  )}
                </div>

                <div className="text-xs border-t border-gray-200 pt-2 text-gray-600">
                  <span className="font-semibold text-gray-700">Reply: </span>
                  {checkResult.message || 'Status retrieved successfully.'}
                </div>
              </div>
            )}
          </div>
        </Card>
      </div>

      {/* ── Recent Modification IPE Submissions Table ── */}
      <Card className="border border-border bg-white rounded-2xl shadow-xs overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-gray-100 flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <Clock className="h-4 w-4 text-[#d97706]" />
            <h3 className="text-base font-bold text-gray-900">
              Recent Modification IPE Submissions
            </h3>
            <span className="text-xs text-gray-400">
              ({historyRows.length} record{historyRows.length === 1 ? '' : 's'})
            </span>
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={loadHistory}
            disabled={isLoadingHistory}
            className="rounded-lg text-xs font-semibold gap-1.5"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isLoadingHistory ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
        </div>

        {isLoadingHistory ? (
          <div className="p-8 text-center text-gray-400 text-sm">
            <RefreshCw className="h-5 w-5 animate-spin mx-auto mb-2 text-[#d97706]" />
            Loading submissions...
          </div>
        ) : historyRows.length === 0 ? (
          <div className="p-8 text-center text-gray-500 text-sm">
            <FileSignature className="h-8 w-8 text-gray-300 mx-auto mb-2" />
            No Modification IPE requests found yet. Submit your first 15-character tracking ID above!
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-gray-50 border-b border-gray-200 text-gray-600 font-bold uppercase tracking-wider text-[10px]">
                  <th className="py-3 px-4">Tracking ID</th>
                  <th className="py-3 px-4">Type</th>
                  <th className="py-3 px-4">Reference</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Amount</th>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {historyRows.map((row) => {
                  const tid = row.query_value || row.reference || '—';
                  const isRowChecking = activeCheckingRow === tid;
                  return (
                    <tr key={row.id || tid} className="hover:bg-gray-50/80 transition-colors">
                      <td className="py-3 px-4 font-mono font-bold text-gray-900">
                        <div className="flex items-center gap-1.5">
                          <span>{tid}</span>
                          <button
                            type="button"
                            onClick={() => copyToClipboard(tid)}
                            title="Copy Tracking ID"
                            className="text-gray-400 hover:text-gray-700 transition-colors"
                          >
                            {copiedText === tid ? (
                              <Check className="h-3 w-3 text-green-600" />
                            ) : (
                              <Copy className="h-3 w-3" />
                            )}
                          </button>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-gray-700 font-medium">
                        {row.category || String(row.reply || '').match(/\[Type:\s*([^\]]+)\]/i)?.[1] || 'Date of Birth'}
                      </td>
                      <td className="py-3 px-4 font-mono text-gray-500">
                        {row.reference || '—'}
                      </td>
                      <td className="py-3 px-4">
                        {getStatusBadge(row.status || 'Pending')}
                      </td>
                      <td className="py-3 px-4 font-bold text-[#008751]">
                        ₦{row.amount_charged || cost}
                      </td>
                      <td className="py-3 px-4 text-gray-400 whitespace-nowrap">
                        {String(row.created_at || '').substring(0, 16).replace('T', ' ')}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => handleCheckStatus(tid)}
                          disabled={isRowChecking}
                          className="rounded-lg text-[11px] h-7 px-2.5 font-bold border-[#008751]/30 text-[#008751] hover:bg-[#008751]/10"
                        >
                          {isRowChecking ? (
                            <RefreshCw className="h-3 w-3 animate-spin" />
                          ) : (
                            'Check Status'
                          )}
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </ContentWidthContainer>
  );
}

