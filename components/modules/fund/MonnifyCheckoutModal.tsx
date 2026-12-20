'use client';

import * as React from 'react';
import { X, Copy, Check, Clock, ExternalLink, ShieldCheck, Landmark, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/atoms/Button';

export interface MonnifyTransferAccount {
  accountNumber: string;
  accountName: string;
  bankName: string;
  bankCode?: string;
  amount: number;
  totalPayable?: number;
  fee?: number;
  paymentReference: string;
  transactionReference: string;
  customerEmail: string;
  expiresOn?: string;
  accountDurationSeconds?: number;
}

export interface MonnifyCheckoutModalProps {
  isOpen: boolean;
  onClose: () => void;
  checkoutUrl?: string | null;
  transferAccount?: MonnifyTransferAccount | null;
  paymentReference: string;
  amount: number;
  customerEmail: string;
  onPaymentSuccess: (amountPaid: number, newBalance?: number) => void;
}

export function MonnifyCheckoutModal({
  isOpen,
  onClose,
  checkoutUrl,
  transferAccount,
  paymentReference,
  amount,
  customerEmail,
  onPaymentSuccess,
}: MonnifyCheckoutModalProps) {
  const [activeTab, setActiveTab] = React.useState<'checkout' | 'details'>(
    transferAccount ? 'details' : 'checkout'
  );
  const [copied, setCopied] = React.useState(false);
  const [isVerifying, setIsVerifying] = React.useState(false);
  const [statusMsg, setStatusMsg] = React.useState<string | null>(null);
  const [secondsRemaining, setSecondsRemaining] = React.useState<number>(
    transferAccount?.accountDurationSeconds || 2400
  );

  // Sync default tab whenever modal opens with/without transferAccount
  React.useEffect(() => {
    if (isOpen) {
      setActiveTab(transferAccount ? 'details' : 'checkout');
      setStatusMsg(null);
    }
  }, [isOpen, transferAccount]);

  // 40-Minute Countdown Timer
  React.useEffect(() => {
    if (!isOpen) return;
    setSecondsRemaining(transferAccount?.accountDurationSeconds || 2400);

    const timer = setInterval(() => {
      setSecondsRemaining((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [isOpen, transferAccount]);

  const formatCountdown = (secs: number) => {
    const mins = Math.floor(secs / 60);
    const s = secs % 60;
    return `${mins} mins ${s < 10 ? '0' : ''}${s} secs`;
  };

  // Background Auto-Verification Polling
  React.useEffect(() => {
    if (!isOpen || !paymentReference) return;

    let isPolling = false;
    const interval = setInterval(async () => {
      if (isPolling) return;
      isPolling = true;
      try {
        const vUrl = `/api/monnify-verify?paymentReference=${encodeURIComponent(
          paymentReference
        )}&email=${encodeURIComponent(customerEmail || '')}&amount=${amount || 0}`;
        const res = await fetch(vUrl, { signal: AbortSignal.timeout(4000) });
        const data = await res.json().catch(() => ({}));
        if (data?.success && (data.walletCredited || data.paymentStatus === 'PAID')) {
          clearInterval(interval);
          setStatusMsg('Payment Confirmed! Your wallet has been credited.');
          setTimeout(() => {
            onPaymentSuccess(data.amountPaid || amount, data.newBalance);
            onClose();
          }, 1200);
        }
      } catch (e) {
      } finally {
        isPolling = false;
      }
    }, 4000);

    return () => clearInterval(interval);
  }, [isOpen, paymentReference, customerEmail, amount, onPaymentSuccess, onClose]);

  // Manual "I have transferred the money" check
  const handleManualCheck = async () => {
    setIsVerifying(true);
    setStatusMsg('Checking bank payment status with Monnify...');
    try {
      const vUrl = `/api/monnify-verify?paymentReference=${encodeURIComponent(
        paymentReference
      )}&email=${encodeURIComponent(customerEmail || '')}&amount=${amount || 0}`;
      const res = await fetch(vUrl);
      const data = await res.json().catch(() => ({}));
      if (data?.success && (data.walletCredited || data.paymentStatus === 'PAID')) {
        setStatusMsg('Payment Confirmed! Your wallet balance has been updated.');
        setTimeout(() => {
          onPaymentSuccess(data.amountPaid || amount, data.newBalance);
          onClose();
        }, 1200);
      } else {
        setStatusMsg(
          data.error ||
            'Payment has not arrived yet. Please ensure you transferred the exact amount to the account below, then click check again in a few moments.'
        );
      }
    } catch (err: any) {
      setStatusMsg('Network issue checking payment. Please wait a moment and try again.');
    } finally {
      setIsVerifying(false);
    }
  };

  const copyAccountNumber = () => {
    if (!transferAccount?.accountNumber) return;
    navigator.clipboard.writeText(transferAccount.accountNumber);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[99999] flex items-center justify-center p-2 sm:p-4 bg-black/80 backdrop-blur-xs animate-in fade-in duration-200"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-[450px] max-h-[94vh] bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col relative animate-in zoom-in-95 duration-150">
        {/* Header matching Monnify Checkout */}
        <div className="bg-slate-900 text-white px-4 py-3 flex items-center justify-between shrink-0 border-b border-slate-800">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="text-xs font-semibold text-slate-300 hover:text-white flex items-center gap-1 cursor-pointer transition-colors"
            >
              <span>← Back to site</span>
            </button>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-bold text-emerald-400 flex items-center gap-1">
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>Monnify Secure</span>
            </span>
            <button
              type="button"
              onClick={onClose}
              className="p-1 rounded-full text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Tab switch for maximum compatibility */}
        {checkoutUrl && transferAccount && (
          <div className="bg-slate-100 p-1 flex border-b border-slate-200 text-xs font-bold shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('details')}
              className={`flex-1 py-1.5 rounded-lg transition-all cursor-pointer ${
                activeTab === 'details'
                  ? 'bg-white text-emerald-800 shadow-xs'
                  : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              Bank Transfer Account
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('checkout')}
              className={`flex-1 py-1.5 rounded-lg transition-all cursor-pointer ${
                activeTab === 'checkout'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              Card / Monnify Window
            </button>
          </div>
        )}

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto flex flex-col">
          {activeTab === 'checkout' && checkoutUrl ? (
            <div className="flex flex-col">
              <div className="relative w-full h-[360px] bg-slate-900">
                <iframe
                  src={checkoutUrl}
                  title="Monnify Payment Checkout"
                  className="w-full h-full border-0"
                  allow="clipboard-write; payment"
                />
              </div>
              <div className="p-3 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                {transferAccount ? (
                  <button
                    type="button"
                    onClick={() => setActiveTab('details')}
                    className="font-bold text-[#008751] hover:underline cursor-pointer"
                  >
                    &larr; View Bank Transfer Account Number
                  </button>
                ) : (
                  <span className="text-[11px] text-slate-500">Monnify Gateway</span>
                )}
                <button
                  type="button"
                  onClick={() => window.open(checkoutUrl, '_blank')}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 px-3 py-1.5 text-[11px] font-bold text-slate-700 cursor-pointer"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span>Open Full Checkout Window</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="p-5 space-y-4 flex-1 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                  <div className="flex items-center gap-2">
                    <div className="h-8 w-8 rounded-lg bg-emerald-100 text-emerald-800 flex items-center justify-center font-bold">
                      <Landmark className="h-4 w-4" />
                    </div>
                    <div>
                      <h4 className="text-xs font-bold text-slate-900">OFONITECH SOLUTIONZ</h4>
                      <p className="text-[11px] text-slate-500 truncate max-w-[200px]">{customerEmail}</p>
                    </div>
                  </div>
                  <div className="text-right">
                    <span className="text-[10px] text-slate-500 uppercase font-semibold">Amount to pay</span>
                    <p className="text-base font-black text-slate-900">₦{Number(amount).toLocaleString()}.00</p>
                  </div>
                </div>

                <div className="mt-4 text-center">
                  <p className="text-xs font-bold text-slate-600 mb-2">Transfer to account details below</p>
                  <div className="bg-slate-50 border-2 border-dashed border-emerald-500/40 rounded-2xl p-4 space-y-2">
                    <span className="text-[11px] font-black tracking-wider uppercase text-slate-600 block">
                      {transferAccount?.bankName || 'MONIEPOINT MICROFINANCE BANK'}
                    </span>
                    <div className="flex items-center justify-center gap-2">
                      <span className="text-2xl font-black font-mono tracking-wider text-emerald-800">
                        {transferAccount?.accountNumber || '—'}
                      </span>
                      <button
                        type="button"
                        onClick={copyAccountNumber}
                        className="px-2.5 py-1 text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg transition-all shadow-xs flex items-center gap-1 active:scale-95 cursor-pointer"
                      >
                        {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                        <span>{copied ? 'Copied' : 'Copy'}</span>
                      </button>
                    </div>
                    <p className="text-[10px] font-bold text-amber-600">Do not save this account no.!</p>
                    <div className="pt-2 border-t border-slate-200/80 text-xs">
                      <span className="text-slate-400 block text-[10px]">Account Name</span>
                      <span className="font-extrabold text-slate-800">
                        {transferAccount?.accountName || 'MONNIFY CHECKOUT'}
                      </span>
                    </div>
                    <div className="pt-2 text-[11px] text-slate-500 flex items-center justify-center gap-1.5 font-medium">
                      <Clock className="h-3.5 w-3.5 text-slate-400" />
                      <span>This one-time account expires in {formatCountdown(secondsRemaining)}</span>
                    </div>
                  </div>
                </div>

                {statusMsg && (
                  <div className="mt-3 p-2.5 rounded-xl bg-blue-50 border border-blue-200 text-xs text-blue-900 font-medium text-center">
                    {statusMsg}
                  </div>
                )}
              </div>

              <div className="space-y-2 pt-3 border-t border-slate-100">
                <Button
                  type="button"
                  onClick={handleManualCheck}
                  isLoading={isVerifying}
                  className="w-full h-11 font-bold text-sm bg-[#ff6600] hover:bg-[#e65c00] text-white shadow-xs rounded-xl"
                >
                  I&apos;ve transferred the money
                </Button>

                {checkoutUrl && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => window.open(checkoutUrl, '_blank')}
                    className="w-full h-9 text-xs font-semibold text-slate-700 hover:text-slate-900 flex items-center justify-center gap-1.5"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    <span>Open in Full Monnify Window</span>
                  </Button>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer info bar */}
        <div className="bg-slate-50 px-4 py-2 border-t border-slate-200 flex items-center justify-between text-[10px] text-slate-500 shrink-0">
          <div className="flex items-center gap-1.5">
            <RefreshCw className="h-3 w-3 text-emerald-600 animate-spin" />
            <span>Listening for incoming deposit...</span>
          </div>
          <span className="font-mono text-slate-400 truncate max-w-[150px]">{paymentReference}</span>
        </div>
      </div>
    </div>
  );
}
