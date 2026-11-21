'use client';

import * as React from 'react';
import {
  CreditCard,
  FileText,
  IdCard,
  Sparkles,
  AlertCircle,
  Clock,
  ShieldAlert,
  Search,
  UserSearch,
  CheckCircle2,
  RefreshCw,
  Copy,
  Check,
  Send,
  History,
} from 'lucide-react';
import { Card } from '@/components/ui/atoms/Card';
import { Badge } from '@/components/ui/atoms/Badge';
import { Button } from '@/components/ui/atoms/Button';
import { Input } from '@/components/ui/atoms/Input';
import { ContentWidthContainer } from '@/components/ui/molecules/ContentWidthContainer';
import { useVerifyIdentityMutation } from '@/redux/api/verificationApi';
import { useAppSelector, useAppDispatch } from '@/redux/hooks';
import { updateWalletBalance } from '@/redux/slices/authSlice';
import { formatMoney } from '@/helpers/format/formatMoney';
import { supabase } from '@/lib/supabase/client';
import { VerifyResultCard } from '@/components/modules/verify/VerifyResultCard';

export type BvnTabMode = 'lookup' | 'retrieval';

export function BvnSelectionPage() {
  const dispatch = useAppDispatch();
  const currentUser = useAppSelector((state) => state.auth.currentUser);
  const [verifyIdentity, { isLoading }] = useVerifyIdentityMutation();

  const [activeTab, setActiveTab] = React.useState<BvnTabMode>('retrieval');

  // Lookup state
  const [bvnInput, setBvnInput] = React.useState('');
  const [resultData, setResultData] = React.useState<any | null>(null);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  // Retrieval state (₦1,500)
  const [retrievalFullName, setRetrievalFullName] = React.useState('');
  const [retrievalPhone, setRetrievalPhone] = React.useState('');
  const [isSubmittingRetrieval, setIsSubmittingRetrieval] = React.useState(false);
  const [retrievalSuccess, setRetrievalSuccess] = React.useState<{ ref: string; message: string } | null>(null);
  const [retrievalError, setRetrievalError] = React.useState<string | null>(null);

  // Status check state
  const [checkRef, setCheckRef] = React.useState('');
  const [isCheckingRef, setIsCheckingRef] = React.useState(false);
  const [checkingRowRef, setCheckingRowRef] = React.useState<string | null>(null);
  const [checkResult, setCheckResult] = React.useState<{ ref: string; status: string; bvn?: string; reply?: string } | null>(null);
  const [copiedBvn, setCopiedBvn] = React.useState(false);

  const [historyRows, setHistoryRows] = React.useState<any[]>([]);

  const normalizedEmail = (currentUser?.email || '').toLowerCase().trim();
  const isAdmin = normalizedEmail === 'brinoekanem@gmail.com' || currentUser?.role === 'admin';
  const isAgent = !isAdmin && currentUser?.role === 'agent';
  const lookupFeeText = isAdmin ? '₦100' : (isAgent ? '₦150' : '₦200');
  const retrievalCost = isAdmin ? 1200 : (isAgent ? 1350 : 1500);
  const retrievalCostDisplay = formatMoney(retrievalCost);

  // Load BVN History (with server-side fallback to avoid RLS 0-rows on localhost)
  const loadBvnHistory = React.useCallback(async () => {
    if (!currentUser?.id && !currentUser?.email) {
      setHistoryRows([]);
      return;
    }
    try {
      let query = supabase
        .from('verification_history')
        .select('*')
        .ilike('service_type', '%bvn%')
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
      let rows: any[] = [];
      if (!error && data && data.length > 0) {
        rows = data;
      } else {
        const { data: { session } } = await supabase.auth.getSession();
        const token = session?.access_token;
        const res = await fetch('/api/bvn-retrieval-history', {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        const json = await res.json();
        if (json.success && json.rows && json.rows.length > 0) {
          rows = json.rows;
        }
      }

      if (!isAdmin) {
        rows = rows.filter((r: any) =>
          (currentUser?.id && r.user_id === currentUser.id) ||
          (currentUser?.email && (r.user_email || '').toLowerCase().trim() === (currentUser.email || '').toLowerCase().trim())
        );
      }

      setHistoryRows(rows);
    } catch (e) {
      console.warn('BVN history client load warning:', e);
      try {
        const { data: { session } } = await supabase.auth.getSession();
        const token = session?.access_token;
        const res = await fetch('/api/bvn-retrieval-history', {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        const json = await res.json();
        if (json.success && json.rows) {
          let rows = json.rows;
          if (!isAdmin) {
            rows = rows.filter((r: any) =>
              (currentUser?.id && r.user_id === currentUser.id) ||
              (currentUser?.email && (r.user_email || '').toLowerCase().trim() === (currentUser.email || '').toLowerCase().trim())
            );
          }
          setHistoryRows(rows);
        }
      } catch (err) {
        console.warn('BVN history fallback error:', err);
        setHistoryRows([]);
      }
    }
  }, [currentUser?.id, currentUser?.email, isAdmin]);

  React.useEffect(() => {
    loadBvnHistory();
  }, [loadBvnHistory]);

  const handleBvnVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setResultData(null);

    const cleanBvn = bvnInput.trim();
    if (!cleanBvn || cleanBvn.length !== 11 || !/^\d{11}$/.test(cleanBvn)) {
      setErrorMessage('Please enter a valid 11-digit Bank Verification Number (BVN).');
      return;
    }

    try {
      const resp = await verifyIdentity({
        verification_type: 'bvn',
        bvn: cleanBvn,
        slip_type: 'premium',
      }).unwrap();

      if (resp.success && resp.data) {
        const respPdf =
          (resp.data as any)?.pdf_url ||
          (resp as any)?.pdf_url ||
          (resp.data as any)?.download_url ||
          (resp as any)?.download_url;
        const respDl =
          (resp.data as any)?.download_url ||
          (resp as any)?.download_url ||
          (resp.data as any)?.pdf_url ||
          (resp as any)?.pdf_url;
        setResultData({
          ...resp.data,
          pdf_url: respPdf,
          download_url: respDl,
        });
        loadBvnHistory();
      } else {
        setErrorMessage(resp.error || 'BVN verification query failed.');
      }
    } catch (err: any) {
      setErrorMessage(err?.data?.error || err.message || 'BVN verification gateway error.');
    }
  };

  const handleBvnRetrievalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setRetrievalError(null);
    setRetrievalSuccess(null);

    const cleanName = retrievalFullName.trim().toUpperCase();
    const cleanPhone = retrievalPhone.trim().replace(/[^0-9]/g, '');

    if (!cleanName || cleanName.length < 3) {
      setRetrievalError('Please enter the customer’s full legal name as registered on BVN.');
      return;
    }
    if (!cleanPhone || cleanPhone.length < 10) {
      setRetrievalError('Please enter a valid 11-digit phone number linked to the BVN.');
      return;
    }

    const currentBal = currentUser?.wallet_balance || 0;
    if (currentBal < retrievalCost) {
      setRetrievalError(
        `Insufficient wallet balance (${formatMoney(currentBal)}). BVN Retrieval requires ${retrievalCostDisplay}. Please fund your wallet.`
      );
      return;
    }

    setIsSubmittingRetrieval(true);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const token = session?.access_token;

      const resp = await fetch('/api/bvn-retrieval', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          full_name: cleanName,
          phone_number: cleanPhone,
        }),
      });

      const data = await resp.json();

      if (data.success) {
        if (data.new_balance !== undefined) {
          dispatch(updateWalletBalance(data.new_balance));
        }

        setRetrievalSuccess({
          ref: data.reference,
          message: data.reply || 'BVN retrieval request submitted successfully! Received as pending.',
        });
        setCheckRef(data.reference || '');
        setRetrievalFullName('');
        setRetrievalPhone('');
        loadBvnHistory();
      } else {
        setRetrievalError(data.error || 'Failed to submit BVN retrieval request.');
      }
    } catch (err: any) {
      setRetrievalError(err.message || 'Network error submitting BVN retrieval request.');
    } finally {
      setIsSubmittingRetrieval(false);
    }
  };

  const handleCheckRetrievalStatus = async (e?: React.FormEvent, targetRef?: string) => {
    if (e) e.preventDefault();
    const ref = (targetRef || checkRef).trim();
    if (!ref) return;

    setIsCheckingRef(true);
    setCheckingRowRef(ref);
    setCheckResult(null);

    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const token = session?.access_token;

      const resp = await fetch('/api/bvn-retrieval-status', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ reference: ref }),
      });

      const data = await resp.json();

      // If refund occurred, update Redux wallet balance in real time!
      if (data.refund?.new_balance !== undefined) {
        dispatch(updateWalletBalance(data.refund.new_balance));
      }

      if (data.success) {
        const liveStatus = data.status || 'PROCESSING';
        const liveBvn = data.bvn || undefined;
        const liveReply =
          data.reply ||
          (liveStatus === 'SUCCESSFUL' ? `BVN: ${liveBvn}` : 'Processing BVN retrieval with gateway.');

        setCheckResult({
          ref,
          status: liveStatus,
          bvn: liveBvn,
          reply: liveReply,
        });

        // Update local history row state immediately
        setHistoryRows((prev) =>
          prev.map((r) =>
            r.reference === ref
              ? {
                  ...r,
                  status: liveStatus.toLowerCase(),
                  reply: liveReply,
                  refunded: data.refund?.refunded ?? r.refunded,
                }
              : r
          )
        );

        loadBvnHistory();
      } else {
        setCheckResult({
          ref,
          status: 'ERROR',
          reply: data.error || 'Failed to check status with live server.',
        });
      }
    } catch (err: any) {
      setCheckResult({
        ref,
        status: 'ERROR',
        reply: err.message || 'Unable to check status at this time.',
      });
    } finally {
      setIsCheckingRef(false);
      setCheckingRowRef(null);
    }
  };

  const copyBvnToClipboard = (bvn: string) => {
    navigator.clipboard.writeText(bvn);
    setCopiedBvn(true);
    setTimeout(() => setCopiedBvn(false), 2000);
  };

  const retrievalHistoryRows = historyRows.filter((r) =>
    String(r.service_type || '').includes('retrieval')
  );

  const lookupHistoryRows = historyRows.filter(
    (r) => !String(r.service_type || '').includes('retrieval')
  );

  return (
    <ContentWidthContainer variant="wide" className="space-y-6">
      {/* ── Page Header ── */}
      <div className="flex items-center gap-3 sm:gap-4">
        <div className="flex h-11 w-11 sm:h-13 sm:w-13 items-center justify-center rounded-xl sm:rounded-2xl bg-gradient-to-br from-[#1565c0] to-[#0d47a1] text-white shadow-sm shrink-0">
          <CreditCard className="h-6 w-6 sm:h-7 sm:w-7" />
        </div>
        <div>
          <h2 className="text-xl sm:text-2xl font-black tracking-tight text-foreground">
            BVN Services
          </h2>
          <p className="text-xs sm:text-sm text-muted-foreground">
            Verify 11-digit BVN or Retrieve Lost BVN using Phone Number &amp; Biodata
          </p>
        </div>
      </div>

      {/* ── Mode Selection Tabs ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
        {/* Tab 1: BVN Retrieval by Phone & Biodata */}
        <button
          type="button"
          onClick={() => {
            setActiveTab('retrieval');
            setErrorMessage(null);
            setResultData(null);
          }}
          className={`text-left rounded-xl sm:rounded-2xl bg-card p-4 sm:p-5 border-2 transition-all duration-200 cursor-pointer shadow-xs flex items-center justify-between gap-3 ${
            activeTab === 'retrieval'
              ? 'border-[#008751] ring-2 ring-[#008751]/20 bg-[#008751]/5'
              : 'border-border hover:border-gray-300'
          }`}
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#e8f5e9] shadow-2xs">
              <UserSearch className="h-5 w-5 text-[#008751]" />
            </div>
            <div className="min-w-0">
              <div className="font-bold text-foreground text-sm sm:text-base mb-0.5 truncate">
                Retrieve Lost BVN
              </div>
              <div className="text-xs text-muted-foreground">
                Recover BVN by Phone Number &amp; Biodata (12hrs–24hrs)
              </div>
            </div>
          </div>
          <div className="font-extrabold text-[#008751] text-xs sm:text-sm shrink-0 px-2.5 py-1 rounded-lg bg-[#008751]/10 border border-[#008751]/20">
            {retrievalCostDisplay}
          </div>
        </button>

        {/* Tab 2: Direct BVN Verification */}
        <button
          type="button"
          onClick={() => {
            setActiveTab('lookup');
            setErrorMessage(null);
            setResultData(null);
          }}
          className={`text-left rounded-xl sm:rounded-2xl bg-card p-4 sm:p-5 border-2 transition-all duration-200 cursor-pointer shadow-xs flex items-center justify-between gap-3 ${
            activeTab === 'lookup'
              ? 'border-[#1565c0] ring-2 ring-[#1565c0]/20 bg-[#1565c0]/5'
              : 'border-border hover:border-gray-300'
          }`}
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#e3f2fd] shadow-2xs">
              <CreditCard className="h-5 w-5 text-[#1565c0]" />
            </div>
            <div className="min-w-0">
              <div className="font-bold text-foreground text-sm sm:text-base mb-0.5 truncate">
                Verify 11-Digit BVN
              </div>
              <div className="text-xs text-muted-foreground">
                Instant lookup &amp; multi-slip download
              </div>
            </div>
          </div>
          <div className="font-extrabold text-[#1565c0] text-xs sm:text-sm shrink-0 px-2.5 py-1 rounded-lg bg-[#1565c0]/10 border border-[#1565c0]/20">
            {lookupFeeText}
          </div>
        </button>
      </div>

      {/* ── Active View ── */}
      {activeTab === 'lookup' && (
        <div className="space-y-4">
          {resultData ? (
            <VerifyResultCard data={resultData} onReset={() => setResultData(null)} />
          ) : (
            <Card className="p-5 sm:p-6 rounded-2xl border border-border shadow-xs space-y-4">
              <div className="pb-3 border-b border-border flex items-center justify-between">
                <h3 className="text-base font-bold text-foreground flex items-center gap-2">
                  <span className="flex h-2.5 w-2.5 rounded-full bg-[#1565c0]" />
                  Verify Bank Verification Number (BVN)
                </h3>
                <Badge variant="secondary" className="font-bold text-xs text-[#1565c0]">
                  Fee: {lookupFeeText}
                </Badge>
              </div>

              {errorMessage && (
                <div className="flex items-center gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3 text-xs sm:text-sm font-semibold text-red-600">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{errorMessage}</span>
                </div>
              )}

              <form onSubmit={handleBvnVerify} className="space-y-4">
                <div>
                  <label className="text-xs font-semibold text-foreground block mb-1.5">
                    11-Digit Bank Verification Number (BVN)
                  </label>
                  <Input
                    value={bvnInput}
                    onChange={(e) => setBvnInput(e.target.value)}
                    placeholder="e.g. 22233344455"
                    maxLength={11}
                    disabled={isLoading}
                    className="h-11 font-mono text-sm"
                    autoFocus
                  />
                  <p className="text-[11px] text-muted-foreground mt-1">
                    Verifies citizen demographic record and provides instant Green Premium, Standard, and Basic slip downloads.
                  </p>
                </div>

                <Button
                  type="submit"
                  variant="default"
                  isLoading={isLoading}
                  className="h-11 px-6 font-bold text-sm bg-[#1565c0] hover:bg-[#0d47a1]"
                >
                  {isLoading ? 'Verifying BVN...' : `Perform BVN Verification (${lookupFeeText})`}
                </Button>
              </form>
            </Card>
          )}
        </div>
      )}

      {/* ── BVN Retrieval Tab (Phone & Biodata) ── */}
      {activeTab === 'retrieval' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6 items-start">
            {/* Form 1: Submit Retrieval */}
            <Card className="p-4 sm:p-6 rounded-2xl border border-border shadow-xs space-y-4">
              <div className="pb-3 border-b border-border flex items-center justify-between">
                <h3 className="text-base font-bold text-foreground flex items-center gap-2">
                  <Send className="h-4 w-4 text-[#008751]" /> Retrieve BVN with Phone &amp; Biodata
                </h3>
                <Badge variant="secondary" className="font-bold text-xs text-[#008751]">
                  Fee: {retrievalCostDisplay}
                </Badge>
              </div>

              {/* Turnaround Notice */}
              <div className="flex items-start gap-2.5 rounded-xl bg-amber-500/10 border border-amber-500/25 p-3 text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
                <Clock className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <div>
                  <strong className="font-bold">Notice:</strong> This service may take <strong>12hrs–24hrs</strong> before result is out.
                </div>
              </div>

              {retrievalSuccess && (
                <div className="p-3.5 rounded-xl border border-green-200 bg-green-50 text-green-900 text-xs font-medium space-y-1">
                  <div className="flex items-center gap-2 font-bold">
                    <CheckCircle2 className="h-4 w-4 text-green-600 shrink-0" />
                    <span>{retrievalSuccess.message}</span>
                  </div>
                  <div className="font-mono text-[11px] pt-1 text-green-700">
                    Reference: <strong>{retrievalSuccess.ref}</strong> (Received as pending)
                  </div>
                </div>
              )}

              {retrievalError && (
                <div className="p-3 rounded-xl border border-red-200 bg-red-50 text-red-700 text-xs font-semibold flex items-center gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{retrievalError}</span>
                </div>
              )}

              <form onSubmit={handleBvnRetrievalSubmit} className="space-y-4">
                <div>
                  <label className="text-xs font-semibold text-foreground block mb-1.5">
                    Full Legal Name (as registered with Bank) <span className="text-red-500">*</span>
                  </label>
                  <Input
                    value={retrievalFullName}
                    onChange={(e) => setRetrievalFullName(e.target.value.toUpperCase())}
                    placeholder="e.g. JOHN MICHAEL DOE"
                    disabled={isSubmittingRetrieval}
                    className="h-11 uppercase font-semibold text-sm"
                    required
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-foreground block mb-1.5">
                    Registered Phone Number <span className="text-red-500">*</span>
                  </label>
                  <Input
                    value={retrievalPhone}
                    onChange={(e) => setRetrievalPhone(e.target.value)}
                    placeholder="e.g. 08012345678"
                    maxLength={11}
                    disabled={isSubmittingRetrieval}
                    className="h-11 font-mono text-sm"
                    required
                  />
                </div>

                <Button
                  type="submit"
                  variant="default"
                  fullWidth
                  isLoading={isSubmittingRetrieval}
                  className="h-11 font-bold text-sm bg-[#008751] hover:bg-[#007043]"
                >
                  {isSubmittingRetrieval
                    ? 'Submitting Retrieval...'
                    : `Submit Retrieval Request (${retrievalCostDisplay})`}
                </Button>

                <p className="text-center text-[11px] text-muted-foreground flex items-center justify-center gap-1.5 pt-0.5">
                  <Clock className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                  <span>This service may take 12hrs–24hrs before result is out</span>
                </p>
              </form>
            </Card>

            {/* Form 2: Check Retrieval Status */}
            <Card className="p-4 sm:p-6 rounded-2xl border border-border shadow-xs space-y-4">
              <div className="pb-3 border-b border-border flex items-center justify-between">
                <h3 className="text-base font-bold text-foreground flex items-center gap-2">
                  <Search className="h-4 w-4 text-sky-600" /> Check Retrieval Status
                </h3>
                <Badge variant="outline" className="text-[10px] text-sky-700 border-sky-200 bg-sky-50">
                  Live Gateway Query
                </Badge>
              </div>

              <form onSubmit={(e) => handleCheckRetrievalStatus(e)} className="space-y-4">
                <div>
                  <label className="text-xs font-semibold text-foreground block mb-1.5">
                    Retrieval Reference Code <span className="text-red-500">*</span>
                  </label>
                  <Input
                    value={checkRef}
                    onChange={(e) => setCheckRef(e.target.value.toUpperCase())}
                    placeholder="e.g. BVR65E8FJAK or BVR_..."
                    disabled={isCheckingRef}
                    className="h-11 font-mono uppercase text-sm"
                    required
                  />
                </div>

                <Button
                  type="submit"
                  variant="outline"
                  fullWidth
                  isLoading={isCheckingRef}
                  className="h-11 font-bold text-sm border-gray-300 text-gray-800 hover:bg-gray-50"
                >
                  {isCheckingRef ? 'Checking Retrieval Status...' : 'Check Status'}
                </Button>
              </form>

              {checkResult && (
                <div className="rounded-xl border border-border bg-muted/40 p-4 space-y-2.5 text-xs">
                  <div className="flex items-center justify-between border-b border-border/60 pb-2">
                    <span className="font-mono font-bold text-foreground">{checkResult.ref}</span>
                    <span
                      className={`inline-flex items-center px-2.5 py-0.5 rounded text-[10px] font-black uppercase tracking-wider ${
                        checkResult.status === 'SUCCESSFUL' || checkResult.status === 'COMPLETED'
                          ? 'bg-emerald-100 text-emerald-800'
                          : checkResult.status === 'FAILED'
                          ? 'bg-red-100 text-red-800'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {checkResult.status}
                    </span>
                  </div>

                  {checkResult.bvn && (
                    <div className="rounded-xl bg-emerald-100/70 border border-emerald-300 p-3 flex items-center justify-between">
                      <div>
                        <span className="text-[10px] font-bold text-emerald-800 uppercase block">
                          Retrieved Bank Verification Number (BVN)
                        </span>
                        <div className="text-base font-black font-mono tracking-widest text-[#008751]">
                          {checkResult.bvn}
                        </div>
                      </div>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => copyBvnToClipboard(checkResult.bvn!)}
                        className="h-8 gap-1 text-xs font-bold border-emerald-400 text-emerald-800 bg-white"
                      >
                        {copiedBvn ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                        {copiedBvn ? 'Copied' : 'Copy BVN'}
                      </Button>
                    </div>
                  )}

                  <p className="text-foreground leading-relaxed font-medium">{checkResult.reply}</p>
                </div>
              )}
            </Card>
          </div>

          {/* ── Request History (Matching User Screenshot 1:1) ── */}
          <div className="rounded-2xl bg-[#070d1e] border border-[#1e293b] p-5 sm:p-6 shadow-md space-y-4">
            <div className="flex items-center justify-between flex-wrap gap-2 mb-1">
              <div className="flex items-center gap-2.5">
                <History className="h-5 w-5 text-[#38bdf8]" />
                <h3 className="text-base sm:text-lg font-black text-white tracking-wide">
                  Request History
                </h3>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => loadBvnHistory()}
                className="text-xs text-sky-400 hover:text-white border-[#1e293b] bg-[#0c1427] hover:bg-[#1e293b] h-8 gap-1.5"
              >
                <RefreshCw className="h-3.5 w-3.5" /> Refresh
              </Button>
            </div>

            <div className="space-y-3">
              {retrievalHistoryRows.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-400 italic bg-[#0b1329] rounded-xl border border-[#1e293b]">
                  No BVN retrieval requests found. Submit your first request above!
                </div>
              ) : (
                retrievalHistoryRows.map((row) => {
                  const name =
                    row.first_name && row.last_name
                      ? `${row.first_name} ${row.last_name}`.toUpperCase()
                      : (row.query_value || 'UNKNOWN').replace(/\s*\(\d+\)\s*/, '').toUpperCase();

                  const phone =
                    row.category ||
                    (row.query_value && row.query_value.match(/\((\d+)\)/)
                      ? row.query_value.match(/\((\d+)\)/)[1]
                      : '—');

                  const rawStatus = String(row.status || '').toLowerCase();
                  const isSuccessful = rawStatus === 'successful' || rawStatus === 'completed';
                  const isFailed = rawStatus === 'failed' || rawStatus === 'refunded' || row.refunded;
                  const isProcessing = !isSuccessful && !isFailed;

                  const extractedBvn =
                    row.reply && row.reply.match(/BVN[:\s]*(\d{11})/i)
                      ? row.reply.match(/BVN[:\s]*(\d{11})/i)[1]
                      : row.bvn ||
                        (row.reply && /^\d{11}$/.test(row.reply.trim()) ? row.reply.trim() : null);

                  const isRowChecking = checkingRowRef === row.reference;

                  return (
                    <div
                      key={row.id || row.reference}
                      className="rounded-xl bg-[#0c1427] border border-[#1e293b] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs hover:border-[#334155] transition-all"
                    >
                      {/* Left: Name, Phone, and BVN badge */}
                      <div className="min-w-0 flex-1">
                        <div className="text-sm sm:text-base font-extrabold text-white tracking-wide uppercase truncate">
                          {name}
                        </div>
                        <div className="text-xs sm:text-sm font-medium text-[#94a3b8] mt-1 tracking-wider">
                          {phone}
                        </div>

                        {/* Retrieved BVN Badge */}
                        {isSuccessful && extractedBvn && (
                          <div className="mt-2.5 flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => copyBvnToClipboard(extractedBvn)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0c2444] border border-[#1d4ed8] text-[#60a5fa] font-mono font-bold text-xs hover:bg-[#0c2444]/80 transition-colors shadow-2xs cursor-pointer"
                              title="Click to copy BVN"
                            >
                              <span>BVN: {extractedBvn}</span>
                              {copiedBvn ? (
                                <Check className="h-3 w-3 text-emerald-400" />
                              ) : (
                                <Copy className="h-3 w-3 text-[#60a5fa]" />
                              )}
                            </button>
                          </div>
                        )}

                        {/* Failed Reason + Refund Note */}
                        {isFailed && (
                          <div className="mt-1 text-[11px] text-red-400 font-medium">
                            {row.reply || 'BVN retrieval could not be processed.'} (Wallet Refunded)
                          </div>
                        )}
                      </div>

                      {/* Right: Status Pill & Check Action */}
                      <div className="flex items-center sm:flex-col sm:items-end justify-between sm:justify-center gap-2 shrink-0">
                        {isProcessing && (
                          <div className="flex items-center gap-2">
                            <span className="text-white font-extrabold text-xs sm:text-sm tracking-widest uppercase">
                              PROCESSING
                            </span>
                            <button
                              type="button"
                              onClick={() => handleCheckRetrievalStatus(undefined, row.reference)}
                              disabled={isRowChecking}
                              className="p-1 rounded-md text-sky-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
                              title="Check live status from server"
                            >
                              <RefreshCw
                                className={`h-3.5 w-3.5 ${isRowChecking ? 'animate-spin' : ''}`}
                              />
                            </button>
                          </div>
                        )}

                        {isSuccessful && (
                          <span className="inline-flex items-center px-3 py-1 rounded-md text-xs sm:text-sm font-black tracking-wider uppercase bg-[#064e3b]/40 border border-[#059669]/30 text-[#34d399]">
                            SUCCESSFUL
                          </span>
                        )}

                        {isFailed && (
                          <span className="inline-flex items-center px-3 py-1 rounded-md text-xs sm:text-sm font-black tracking-wider uppercase bg-[#7f1d1d]/40 border border-[#b91c1c]/30 text-[#f87171]">
                            FAILED
                          </span>
                        )}

                        <span className="text-[10px] text-[#64748b] font-mono">
                          Ref: {row.reference || '—'}
                        </span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* ── Lookup History Table (When in Lookup Tab) ── */}
      {activeTab === 'lookup' && (
        <div className="rounded-2xl border border-border bg-card shadow-xs overflow-hidden mt-8">
          <div className="p-4 sm:p-5 border-b border-border flex items-center justify-between flex-wrap gap-2">
            <div>
              <h3 className="text-base font-bold text-foreground flex items-center gap-2">
                <Clock className="h-4 w-4 text-[#1565c0]" /> 24-Hour BVN History &amp; Retrieval Tracker
              </h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                BVN lookups from the past 24 hours (Free re-downloads available)
              </p>
            </div>
            <Badge variant="outline" className="text-[11px] gap-1 py-1 font-bold text-sky-700 bg-sky-50 border-sky-200">
              <ShieldAlert className="h-3.5 w-3.5" /> 24h Free Re-Download
            </Badge>
          </div>

          <div className="overflow-x-auto -webkit-overflow-scrolling-touch">
            {lookupHistoryRows.length === 0 ? (
              <div className="p-8 text-center text-xs text-muted-foreground italic">
                No BVN verifications processed in the last 24 hours.
              </div>
            ) : (
              <table className="w-full min-w-[620px] text-left text-xs">
                <thead className="bg-muted/50 text-muted-foreground font-bold border-b border-border uppercase tracking-wider text-[10px]">
                  <tr>
                    <th className="px-4 py-3">Timestamp</th>
                    <th className="px-4 py-3">Service</th>
                    <th className="px-4 py-3">Target / Name</th>
                    <th className="px-4 py-3">Fee</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {lookupHistoryRows.map((row) => (
                    <tr key={row.id} className="hover:bg-muted/30 transition-colors">
                      <td className="px-4 py-3 whitespace-nowrap text-muted-foreground">
                        {new Date(row.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </td>
                      <td className="px-4 py-3 font-semibold uppercase text-foreground">
                        <span className="inline-block rounded px-2 py-0.5 text-[9px] font-bold bg-sky-100 text-sky-800">
                          BVN LOOKUP
                        </span>
                      </td>
                      <td className="px-4 py-3 font-mono font-bold text-foreground">
                        {row.query_value || '—'}
                      </td>
                      <td className="px-4 py-3 font-bold text-[#008751]">
                        {formatMoney(row.amount_charged || 0)}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex items-center rounded-md px-2 py-0.5 text-[10px] font-bold ${
                            row.status === 'completed' || row.status === 'successful'
                              ? 'bg-green-50 text-green-700 border border-green-200'
                              : 'bg-amber-50 text-amber-700 border border-amber-200'
                          }`}
                        >
                          {(row.status || 'completed').toUpperCase()}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        {row.download_url ? (
                          <a
                            href={row.download_url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] font-bold text-[#008751] hover:underline"
                          >
                            Slip PDF
                          </a>
                        ) : (
                          <span className="text-[11px] text-muted-foreground">Verified</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* ── Note Alert Banner ── */}
      <div className="flex items-start gap-3 rounded-xl bg-[#fffbe6] border border-[#ffe58f] p-3.5 sm:p-4 text-xs sm:text-sm text-[#7a5f00] leading-relaxed">
        <Sparkles className="h-5 w-5 text-[#f59e0b] shrink-0 mt-0.5" />
        <div>
          <strong>Note:</strong> We don&apos;t charge for &apos;no record found&apos; verification results — your wallet is only debited upon successful gateway confirmation. If a BVN retrieval fails, your wallet is automatically refunded.
        </div>
      </div>
    </ContentWidthContainer>
  );
}
