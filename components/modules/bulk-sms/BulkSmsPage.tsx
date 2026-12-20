'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  ArrowRight,
  MessageSquare,
  Upload,
  RefreshCw,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Eye,
  Copy,
  Check,
  X,
  Trash2,
  Users,
} from 'lucide-react';
import { ContentWidthContainer } from '@/components/ui/molecules/ContentWidthContainer';
import { Input } from '@/components/ui/atoms/Input';
import { useAppDispatch, useAppSelector } from '@/redux/hooks';
import { updateWalletBalance } from '@/redux/slices/authSlice';
import { formatMoney } from '@/helpers/format/formatMoney';
import { supabase } from '@/lib/supabase/client';
import { ServicePaymentConnector } from '@/components/modules/fund/ServicePaymentConnector';
import {
  MAX_SMS_RECIPIENTS,
  SENDER_ID_MAX_LEN,
  SMS_GATEWAYS,
  SMS_PRICE_PER_PAGE,
  SmsGatewayId,
  calculateBulkSmsCost,
  calculateSmsPages,
  isValidSenderId,
  parseSmsRecipients,
  sanitizeSenderId,
} from '@/lib/bulkSmsConfig';

function getSmsStatusBadge(status?: string, refunded?: boolean) {
  const s = String(status || 'pending').toLowerCase().trim();
  if (refunded || s === 'refunded') {
    return (
      <span className="inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold bg-[#f3e8ff] text-[#7e22ce] border border-[#e9d5ff]">
        Refunded
      </span>
    );
  }
  if (s === 'delivered') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold bg-[#dcfce7] text-[#15803d] border border-[#86efac]">
        <CheckCircle2 className="h-3 w-3 shrink-0" /> Delivered
      </span>
    );
  }
  if (s === 'sent') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold bg-[#dcfce7] text-[#15803d] border border-[#86efac]">
        Sent
      </span>
    );
  }
  if (s === 'partial') {
    return (
      <span className="inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold bg-[#fef3c7] text-[#b45309] border border-[#fde68a]">
        Partial
      </span>
    );
  }
  if (s === 'failed' || s === 'rejected') {
    return (
      <span className="inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold bg-[#fee2e2] text-[#b91c1c] border border-[#fecaca]">
        Failed
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold bg-[#e0f2fe] text-[#0369a1] border border-[#bae6fd]">
      Pending
    </span>
  );
}

export function BulkSmsPage() {
  const dispatch = useAppDispatch();
  const currentUser = useAppSelector((state) => state.auth.currentUser);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  const [senderId, setSenderId] = React.useState('');
  const [gateway, setGateway] = React.useState<SmsGatewayId>('direct-corporate');
  const [recipientsText, setRecipientsText] = React.useState('');
  const [messageBody, setMessageBody] = React.useState('');
  const [isSending, setIsSending] = React.useState(false);
  const [submitPaySignal, setSubmitPaySignal] = React.useState(0);
  const [gatewayConfigured, setGatewayConfigured] = React.useState<boolean | null>(null);
  const [gatewayMode, setGatewayMode] = React.useState<'sandbox' | 'live'>('sandbox');
  const [statusMsg, setStatusMsg] = React.useState<{
    type: 'success' | 'error';
    text: string;
    ref?: string;
  } | null>(null);

  const [historyRows, setHistoryRows] = React.useState<any[]>([]);
  const [isRefreshing, setIsRefreshing] = React.useState(false);
  const [viewRow, setViewRow] = React.useState<any | null>(null);
  const [copiedMsg, setCopiedMsg] = React.useState(false);

  const parsedRecipients = React.useMemo(() => parseSmsRecipients(recipientsText), [recipientsText]);
  const pageInfo = React.useMemo(() => calculateSmsPages(messageBody), [messageBody]);
  const totalCost = React.useMemo(
    () => calculateBulkSmsCost(parsedRecipients.valid.length, pageInfo.pages),
    [parsedRecipients.valid.length, pageInfo.pages]
  );
  const walletBalanceNum = Number(currentUser?.wallet_balance ?? 0);

  const loadHistory = React.useCallback(async () => {
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession().catch(() => ({ data: { session: null } }));
      const token = session?.access_token;
      const resp = await fetch('/api/bulk-sms', {
        cache: 'no-store',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!resp.ok) return;
      const json = await resp.json().catch(() => null);
      if (json?.success) {
        if (Array.isArray(json.rows)) setHistoryRows(json.rows);
        if (typeof json.configured === 'boolean') setGatewayConfigured(json.configured);
        if (json.mode === 'live' || json.mode === 'sandbox') setGatewayMode(json.mode);
      }
    } catch {}
  }, []);

  React.useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setStatusMsg({ type: 'error', text: 'Contacts file must be 2 MB or smaller (.txt or .csv).' });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const content = String(reader.result || '').trim();
      if (content) {
        setRecipientsText((prev) => (prev.trim() ? `${prev.trim()}\n${content}` : content));
        setStatusMsg(null);
      }
      if (fileInputRef.current) fileInputRef.current.value = '';
    };
    reader.readAsText(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);

    const cleanSender = senderId.trim();
    if (!isValidSenderId(cleanSender)) {
      setStatusMsg({
        type: 'error',
        text: 'Please enter a valid Brand Name / Sender ID (3 to 11 alphanumeric characters).',
      });
      return;
    }
    if (parsedRecipients.valid.length === 0) {
      setStatusMsg({
        type: 'error',
        text: 'Enter at least one valid Nigerian phone number (e.g. 08031234567 or 2348031234567).',
      });
      return;
    }
    if (parsedRecipients.overLimitCount > 0) {
      setStatusMsg({
        type: 'error',
        text: `Maximum ${MAX_SMS_RECIPIENTS.toLocaleString()} unique recipients allowed per send. Remove ${parsedRecipients.overLimitCount.toLocaleString()} extra contact(s).`,
      });
      return;
    }
    if (!messageBody.trim()) {
      setStatusMsg({ type: 'error', text: 'Please enter your SMS message text.' });
      return;
    }

    if (walletBalanceNum < totalCost) {
      setStatusMsg({
        type: 'error',
        text: `Insufficient wallet balance (${formatMoney(walletBalanceNum)}). Sending ${parsedRecipients.valid.length.toLocaleString()} contact(s) × ${pageInfo.pages} page(s) requires ${formatMoney(totalCost)}. Transfer to your virtual account or complete payment via Monnify.`,
      });
      setSubmitPaySignal((s) => s + 1);
      return;
    }

    setIsSending(true);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const token = session?.access_token;

      const resp = await fetch('/api/bulk-sms', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          senderId: cleanSender,
          gateway,
          recipients: parsedRecipients.valid,
          message: messageBody.trim(),
        }),
      });

      const result = await resp.json().catch(() => ({}));
      if (result.new_balance !== undefined && result.new_balance !== null) {
        dispatch(updateWalletBalance(Number(result.new_balance)));
      }

      if (result.success) {
        setStatusMsg({
          type: 'success',
          text: result.reply || `Bulk SMS sent to ${result.sent_count} contact(s)!`,
          ref: result.reference,
        });
        setRecipientsText('');
        setMessageBody('');
        loadHistory();
      } else {
        if (resp.status === 402 || /insufficient/i.test(String(result?.error || ''))) {
          setSubmitPaySignal((s) => s + 1);
        }
        setStatusMsg({
          type: 'error',
          text: result.error || 'Failed to send Bulk SMS.',
          ref: result.reference,
        });
        loadHistory();
      }
    } catch (err: any) {
      setStatusMsg({
        type: 'error',
        text: err?.message || 'Network error while sending Bulk SMS.',
      });
    } finally {
      setIsSending(false);
    }
  };

  return (
    <ContentWidthContainer variant="wide" className="py-5 space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-[#008751] transition-colors mb-1.5"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Dashboard
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-black tracking-tight text-foreground flex items-center gap-2">
              <MessageSquare className="h-5 w-5 text-[#008751]" />
              Bulk SMS
            </h1>
            <span className="inline-flex items-center rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[10px] font-bold text-[#008751]">
              ₦{SMS_PRICE_PER_PAGE} / SMS page
            </span>
            <span className="inline-flex items-center rounded-full bg-sky-50 border border-sky-200 px-2.5 py-0.5 text-[10px] font-bold text-sky-700">
              Max {MAX_SMS_RECIPIENTS.toLocaleString()} contacts
            </span>
            {gatewayConfigured && gatewayMode === 'sandbox' && (
              <span className="inline-flex items-center rounded-full bg-amber-50 border border-amber-300 px-2.5 py-0.5 text-[10px] font-bold text-amber-800">
                Sandbox Mode
              </span>
            )}
          </div>
          <p className="text-xs text-muted-foreground mt-0.5">
            Send SMS messages to multiple Nigerian contacts at once using your custom brand name (Sender ID).
          </p>
        </div>

        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 px-4 py-2.5 shrink-0 flex flex-col justify-center">
          <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-800/80">
            Wallet Balance
          </span>
          <span className="text-base sm:text-lg font-black text-[#008751] font-mono">
            {formatMoney(walletBalanceNum)}
          </span>
        </div>
      </div>

      {gatewayConfigured === false && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 flex items-start gap-2.5 text-xs text-amber-950">
          <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <span className="font-extrabold">Gateway Setup Required:</span>{' '}
            Add <code className="font-mono bg-amber-100 px-1 py-0.5 rounded">BULKSMS_API_TOKEN</code> on the server to activate SMS delivery. Wallets are never debited while the gateway token is missing.
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="rounded-2xl border border-black/10 bg-white p-4 sm:p-6 shadow-xs space-y-5">
          {/* Sender ID & Delivery Route */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <label className="text-xs font-bold text-gray-800">
                  Brand Name / Sender ID <span className="text-red-500">*</span>
                </label>
                <span className="text-[11px] font-bold text-gray-400">
                  {senderId.length} / {SENDER_ID_MAX_LEN} chars
                </span>
              </div>
              <Input
                type="text"
                maxLength={SENDER_ID_MAX_LEN}
                value={senderId}
                onChange={(e) => setSenderId(sanitizeSenderId(e.target.value))}
                placeholder="e.g. YourBrand"
                className="h-11 text-sm bg-white border-gray-300 focus:border-[#008751]"
                required
              />
              <p className="text-[11px] text-gray-400 mt-1">
                3–11 letters, numbers, spaces, or hyphens. Tip: Register your Sender ID on BulkSMS Nigeria for reliable Corporate/OTP delivery and to prevent promotional-route rejections.
              </p>
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-800 mb-1.5">
                Delivery Route
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {SMS_GATEWAYS.map((gw) => {
                  const active = gateway === gw.id;
                  return (
                    <button
                      key={gw.id}
                      type="button"
                      onClick={() => setGateway(gw.id)}
                      className={`text-left rounded-xl border px-3 py-2 text-xs transition-all cursor-pointer ${
                        active
                          ? 'border-[#008751] bg-emerald-50 text-emerald-950 ring-1 ring-[#008751]'
                          : 'border-gray-200 bg-white text-gray-700 hover:border-emerald-300'
                      }`}
                    >
                      <div className="font-bold leading-tight">{gw.label}</div>
                      <div className="text-[10px] opacity-75 mt-0.5 leading-snug">{gw.description}</div>
                    </button>
                  );
                })}
              </div>
              {gatewayMode === 'sandbox' && (
                <p className="text-[10px] text-amber-700 mt-1">
                  Sandbox mode auto-simulates delivery; selected route applies when live.
                </p>
              )}
            </div>
          </div>

          {/* Multiple Recipients Box */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-bold text-gray-800 flex items-center gap-1.5">
                <Users className="h-4 w-4 text-[#008751]" />
                Recipients (Multiple Contacts) <span className="text-red-500">*</span>
              </label>
              <div className="flex items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".txt,.csv,text/plain,text/csv"
                  onChange={handleFileUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 px-3 py-1.5 text-[11px] font-bold text-[#008751] cursor-pointer"
                >
                  <Upload className="h-3.5 w-3.5" />
                  Upload .TXT / .CSV
                </button>
                {recipientsText && (
                  <button
                    type="button"
                    onClick={() => setRecipientsText('')}
                    className="inline-flex items-center gap-1 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 px-2.5 py-1.5 text-[11px] font-semibold text-gray-600 cursor-pointer"
                  >
                    <Trash2 className="h-3 w-3" /> Clear
                  </button>
                )}
              </div>
            </div>

            <textarea
              rows={5}
              value={recipientsText}
              onChange={(e) => setRecipientsText(e.target.value)}
              placeholder={`Paste phone numbers separated by new lines, commas, or spaces:\n08031234567\n+2348098765432\n2347012345678`}
              className="w-full rounded-xl border border-gray-300 bg-white px-3.5 py-2.5 text-xs font-mono text-gray-900 focus:border-[#008751] focus:outline-none focus:ring-1 focus:ring-[#008751]"
              required
            />

            <div className="flex flex-wrap items-center gap-2 text-[11px]">
              <span className="inline-flex items-center rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 font-bold text-[#008751]">
                Valid Unique: {parsedRecipients.valid.length.toLocaleString()} / {MAX_SMS_RECIPIENTS.toLocaleString()}
              </span>
              {parsedRecipients.duplicatesCount > 0 && (
                <span className="inline-flex items-center rounded-full bg-sky-50 border border-sky-200 px-2.5 py-0.5 font-semibold text-sky-700">
                  Duplicates Removed: {parsedRecipients.duplicatesCount.toLocaleString()}
                </span>
              )}
              {parsedRecipients.invalid.length > 0 && (
                <span className="inline-flex items-center rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 font-semibold text-amber-800">
                  Invalid Skipped: {parsedRecipients.invalid.length.toLocaleString()}
                </span>
              )}
              {parsedRecipients.overLimitCount > 0 && (
                <span className="inline-flex items-center rounded-full bg-red-50 border border-red-200 px-2.5 py-0.5 font-bold text-red-700">
                  Over Limit: +{parsedRecipients.overLimitCount.toLocaleString()}
                </span>
              )}
            </div>
          </div>

          {/* Message Composer */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-bold text-gray-800">
                SMS Message <span className="text-red-500">*</span>
              </label>
              <div className="flex items-center gap-2 text-[11px] font-bold">
                <span className="rounded-full bg-gray-100 border border-gray-200 px-2.5 py-0.5 text-gray-700">
                  {pageInfo.encoding}
                </span>
                <span className="text-gray-600 font-mono">
                  {pageInfo.units} chars
                </span>
                <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[#008751]">
                  {pageInfo.pages} page{pageInfo.pages === 1 ? '' : 's'}
                </span>
              </div>
            </div>

            <textarea
              rows={5}
              value={messageBody}
              onChange={(e) => setMessageBody(e.target.value)}
              placeholder="Type your SMS message here..."
              className="w-full rounded-xl border border-gray-300 bg-white px-3.5 py-2.5 text-sm text-gray-900 focus:border-[#008751] focus:outline-none focus:ring-1 focus:ring-[#008751]"
              required
            />
            <p className="text-[11px] text-gray-400">
              GSM-7: {pageInfo.singleLimit} chars = 1 page ({pageInfo.multiLimit} chars/page for multi-part) · Unicode/emoji: 70 chars = 1 page (67 chars/page for multi-part).
            </p>
          </div>
        </div>

        {/* Live Cost Breakdown */}
        <div className="rounded-2xl border border-emerald-200 bg-white p-4 shadow-2xs space-y-2 text-xs">
          <div className="font-extrabold text-gray-900">Cost Breakdown</div>
          <div className="flex items-center justify-between text-gray-600">
            <span>Valid Unique Contacts</span>
            <span className="font-mono font-bold text-gray-900">{parsedRecipients.valid.length.toLocaleString()}</span>
          </div>
          <div className="flex items-center justify-between text-gray-600">
            <span>SMS Pages per Contact</span>
            <span className="font-mono font-bold text-gray-900">{pageInfo.pages}</span>
          </div>
          <div className="flex items-center justify-between text-gray-600">
            <span>Rate per SMS Page</span>
            <span className="font-mono font-bold text-gray-900">{formatMoney(SMS_PRICE_PER_PAGE)}</span>
          </div>
          <div className="flex items-center justify-between pt-2 border-t border-gray-100 text-sm font-black text-gray-900">
            <span>Total Wallet Charge</span>
            <span className="font-mono text-[#008751]">{formatMoney(totalCost)}</span>
          </div>
        </div>

        {/* Payment Gateway & Dedicated Virtual Account Connector */}
        <ServicePaymentConnector
          serviceLabel="Bulk SMS"
          requiredAmount={totalCost}
          redirectPath="/bulk-sms"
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
                <div className="mt-1 font-mono text-[11px] opacity-85">Reference: {statusMsg.ref}</div>
              )}
            </div>
          </div>
        )}

        {/* Bottom Submit Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-2xl border border-black/10 bg-white px-4 py-3.5 shadow-2xs">
          <div className="flex items-center gap-2 text-[11px] text-gray-500">
            <ShieldCheck className="h-4 w-4 text-[#008751] shrink-0" />
            <span>
              Total: <strong className="text-gray-900">{formatMoney(totalCost)}</strong> · Auto-refunded if gateway rejects
            </span>
          </div>
          <button
            type="submit"
            disabled={isSending}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#008751] hover:bg-[#007043] text-white px-6 py-3 text-xs sm:text-sm font-bold shadow-xs transition-all disabled:opacity-60 cursor-pointer"
          >
            {isSending ? (
              <>
                <RefreshCw className="h-4 w-4 animate-spin" />
                Sending SMS...
              </>
            ) : (
              <>
                Submit
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </button>
        </div>
      </form>

      {/* Sent History Table */}
      <div className="rounded-2xl border border-black/10 bg-white shadow-xs overflow-hidden">
        <div className="flex items-center justify-between gap-3 px-4 py-3.5 border-b border-black/10">
          <div>
            <h3 className="text-sm font-bold text-gray-900">My Bulk SMS History</h3>
            <p className="text-[11px] text-gray-500">Your sent SMS campaigns &amp; delivery statuses</p>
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

        <div className="overflow-x-auto">
          {historyRows.length === 0 ? (
            <div className="py-10 text-center text-xs text-gray-400 italic bg-gray-50/40">
              No Bulk SMS batches sent yet.
            </div>
          ) : (
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-gray-200 bg-gray-50 text-[11px] font-bold uppercase tracking-wider text-gray-500">
                  <th className="px-4 py-3">Brand / Sender ID</th>
                  <th className="px-4 py-3">Contacts</th>
                  <th className="px-4 py-3">Pages</th>
                  <th className="px-4 py-3">Cost</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {historyRows.map((row) => {
                  const d = row.sms_details || {};
                  return (
                    <tr key={row.id || row.reference} className="hover:bg-gray-50/60">
                      <td className="px-4 py-3 font-bold text-gray-900">{d.senderId || row.first_name || '—'}</td>
                      <td className="px-4 py-3 font-mono text-gray-700">
                        {Number(d.recipientCount || 0).toLocaleString() || row.last_name || '—'}
                      </td>
                      <td className="px-4 py-3 font-mono text-gray-700">{d.pages || row.middle_name || '—'}</td>
                      <td className="px-4 py-3 font-mono font-bold text-gray-900">
                        {formatMoney(row.amount_charged ?? d.amountCharged ?? 0)}
                      </td>
                      <td className="px-4 py-3">{getSmsStatusBadge(row.status, row.refunded)}</td>
                      <td className="px-4 py-3 text-[11px] text-gray-500 whitespace-nowrap">
                        {row.created_at ? new Date(row.created_at).toLocaleString() : '—'}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setViewRow(row);
                            setCopiedMsg(false);
                          }}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#008751] hover:bg-[#007043] px-2.5 py-1 text-[11px] font-bold text-white cursor-pointer"
                        >
                          <Eye className="h-3 w-3" /> View
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* View Batch Details Modal */}
      {viewRow && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-2xl bg-white shadow-2xl border border-gray-200 overflow-hidden max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between px-4 py-3.5 border-b border-gray-200 bg-gray-50">
              <div className="font-bold text-sm text-gray-900">
                Bulk SMS Details · {viewRow.reference || ''}
              </div>
              <button
                type="button"
                onClick={() => setViewRow(null)}
                className="rounded-lg p-1 text-gray-500 hover:bg-gray-200 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-4 overflow-y-auto space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-2 rounded-xl border border-gray-200 bg-gray-50 p-3">
                <div><strong>Sender ID:</strong> {viewRow.sms_details?.senderId || '—'}</div>
                <div><strong>Gateway:</strong> {viewRow.sms_details?.gateway || '—'}</div>
                <div><strong>Sent:</strong> {viewRow.sms_details?.sentCount ?? '—'}</div>
                <div><strong>Failed:</strong> {viewRow.sms_details?.failedCount ?? '—'}</div>
                <div><strong>Pages:</strong> {viewRow.sms_details?.pages ?? '—'}</div>
                <div><strong>Refunded:</strong> {formatMoney(viewRow.sms_details?.refundAmount || 0)}</div>
              </div>
              {viewRow.sms_details?.routeNotice && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-[11px] text-amber-900">
                  <strong>Route Notice:</strong> {viewRow.sms_details.routeNotice}
                </div>
              )}
              <div>
                <div className="font-bold text-gray-700 mb-1">Message</div>
                <div className="whitespace-pre-wrap rounded-xl border border-gray-200 bg-white p-3 text-xs text-gray-800">
                  {viewRow.sms_details?.message || '—'}
                </div>
              </div>
              {Array.isArray(viewRow.sms_details?.recipientsPreview) && viewRow.sms_details.recipientsPreview.length > 0 && (
                <div>
                  <div className="font-bold text-gray-700 mb-1">
                    Recipients ({viewRow.sms_details.recipientCount} total{viewRow.sms_details.recipientsTruncated ? ', showing first 500' : ''})
                  </div>
                  <div className="max-h-36 overflow-y-auto rounded-xl border border-gray-200 bg-gray-50 p-2.5 font-mono text-[11px] text-gray-700">
                    {viewRow.sms_details.recipientsPreview.join(', ')}
                  </div>
                </div>
              )}
              {viewRow.reply && (
                <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-2.5 text-[11px] text-emerald-900">
                  {viewRow.reply}
                </div>
              )}
            </div>
            <div className="flex items-center justify-end gap-2 px-4 py-3 border-t border-gray-200 bg-gray-50">
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(String(viewRow.sms_details?.message || ''));
                  setCopiedMsg(true);
                  setTimeout(() => setCopiedMsg(false), 2000);
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-gray-300 bg-white hover:bg-gray-100 px-3 py-1.5 text-xs font-semibold text-gray-700 cursor-pointer"
              >
                {copiedMsg ? <Check className="h-3.5 w-3.5 text-[#008751]" /> : <Copy className="h-3.5 w-3.5" />}
                {copiedMsg ? 'Copied' : 'Copy Message'}
              </button>
              <button
                type="button"
                onClick={() => setViewRow(null)}
                className="rounded-lg bg-[#008751] hover:bg-[#007043] px-4 py-1.5 text-xs font-bold text-white cursor-pointer"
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
