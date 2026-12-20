'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  Copy,
  Check,
  CreditCard,
  Landmark,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Wallet,
} from 'lucide-react';
import { useAppDispatch, useAppSelector } from '@/redux/hooks';
import { updateDedicatedAccount, updateWalletBalance } from '@/redux/slices/authSlice';
import { formatMoney } from '@/helpers/format/formatMoney';
import { supabase } from '@/lib/supabase/client';
import { MonnifyCheckoutModal, MonnifyTransferAccount } from '@/components/modules/fund/MonnifyCheckoutModal';
import { NinKycModal } from '@/components/modules/dashboard/NinKycModal';

export interface ServicePaymentConnectorProps {
  serviceLabel: string;
  requiredAmount: number;
  redirectPath: string;
  /** Increment to programmatically launch the Monnify checkout modal when wallet is short */
  launchGatewaySignal?: number;
  onPaymentConfirmed?: (newBalance: number) => void;
  compact?: boolean;
}

export function ServicePaymentConnector({
  serviceLabel,
  requiredAmount,
  redirectPath,
  launchGatewaySignal = 0,
  onPaymentConfirmed,
  compact = false,
}: ServicePaymentConnectorProps) {
  const dispatch = useAppDispatch();
  const currentUser = useAppSelector((state) => state.auth.currentUser);

  const walletBalance = Number(currentUser?.wallet_balance ?? 0);
  const feeAmount = Math.max(0, Number(requiredAmount || 0));
  const hasSufficientBalance = feeAmount <= 0 || walletBalance >= feeAmount;
  const shortfallAmount = Math.max(0, feeAmount - walletBalance);
  const payableGatewayAmount = Math.max(
    100,
    Math.ceil(shortfallAmount > 0 ? shortfallAmount : feeAmount || 1000)
  );

  const [virtualAccount, setVirtualAccount] = React.useState<{
    accountNumber: string;
    bankName: string;
    accountName: string;
  } | null>(null);
  const [copiedAcct, setCopiedAcct] = React.useState(false);
  const [isInitializingPay, setIsInitializingPay] = React.useState(false);
  const [isSyncingBalance, setIsSyncingBalance] = React.useState(false);
  const [isKycModalOpen, setIsKycModalOpen] = React.useState(false);
  const [gatewayNotice, setGatewayNotice] = React.useState<{
    type: 'success' | 'warning' | 'error';
    text: string;
  } | null>(null);
  const [checkoutModalProps, setCheckoutModalProps] = React.useState<{
    isOpen: boolean;
    checkoutUrl?: string | null;
    transferAccount?: MonnifyTransferAccount | null;
    paymentReference: string;
    amount: number;
    customerEmail: string;
  } | null>(null);

  const syncWalletBalanceFromServer = React.useCallback(
    async (silent = false) => {
      if (!silent) {
        setIsSyncingBalance(true);
        setGatewayNotice(null);
      }
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession().catch(() => ({ data: { session: null } }));
        const token = session?.access_token;

        let latestBal: number | null = null;
        if (token || process.env.NODE_ENV === 'development') {
          const meRes = await fetch('/api/auth/me', {
            cache: 'no-store',
            headers: token ? { Authorization: `Bearer ${token}` } : {},
          });
          if (meRes.ok) {
            const meJson = await meRes.json().catch(() => null);
            if (meJson?.success && meJson.user?.wallet_balance !== undefined) {
              latestBal = Number(meJson.user.wallet_balance) || 0;
            }
          }
        }

        if (latestBal === null && currentUser?.email) {
          const { data: uRow } = await supabase
            .from('users')
            .select('wallet_balance')
            .ilike('email', currentUser.email.trim())
            .maybeSingle();
          if (uRow && uRow.wallet_balance !== undefined) {
            latestBal = Number(uRow.wallet_balance) || 0;
          }
        }

        if (latestBal !== null) {
          dispatch(updateWalletBalance(latestBal));
          onPaymentConfirmed?.(latestBal);
          if (!silent) {
            if (latestBal >= feeAmount) {
              setGatewayNotice({
                type: 'success',
                text: `Wallet balance synced (${formatMoney(latestBal)}). Ready to submit ${serviceLabel}.`,
              });
            } else {
              setGatewayNotice({
                type: 'warning',
                text: `Current wallet balance is ${formatMoney(latestBal)}. Transfer ${formatMoney(
                  Math.max(0, feeAmount - latestBal)
                )} to your virtual account or pay via Monnify Gateway to submit.`,
              });
            }
          }
        } else if (!silent) {
          setGatewayNotice({
            type: 'warning',
            text: 'Could not reach balance server yet. Please try again in a moment.',
          });
        }
      } catch {
        if (!silent) {
          setGatewayNotice({
            type: 'error',
            text: 'Network error checking wallet balance.',
          });
        }
      } finally {
        if (!silent) {
          setIsSyncingBalance(false);
        }
      }
    },
    [currentUser?.email, dispatch, feeAmount, onPaymentConfirmed, serviceLabel]
  );

  // Resolve customer's permanent Dedicated Virtual Account
  React.useEffect(() => {
    const cleanNin = String(
      currentUser?.nin || currentUser?.user_metadata?.nin || ''
    )
      .replace(/\D/g, '')
      .trim();
    const slicedNin = cleanNin.length >= 10 ? cleanNin.slice(-10) : '';

    const storedAcct =
      currentUser?.monnify_account_number &&
      currentUser.monnify_account_number !== '6693364852' &&
      currentUser.monnify_account_number !== slicedNin
        ? currentUser.monnify_account_number
        : currentUser?.user_metadata?.monnify_account_number &&
            currentUser.user_metadata.monnify_account_number !== '6693364852' &&
            currentUser.user_metadata.monnify_account_number !== slicedNin
          ? currentUser.user_metadata.monnify_account_number
          : null;

    if (storedAcct) {
      setVirtualAccount({
        accountNumber: String(storedAcct).slice(-10),
        bankName: currentUser?.monnify_bank_name || 'Moniepoint',
        accountName: String(
          currentUser?.monnify_account_name ||
            currentUser?.user_metadata?.monnify_account_name ||
            currentUser?.full_name ||
            'VERIFIED ACCOUNT'
        )
          .toUpperCase()
          .trim(),
      });
      return;
    }

    if (!currentUser?.id && !currentUser?.email) return;
    let active = true;
    (async () => {
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession().catch(() => ({ data: { session: null } }));
        const token = session?.access_token;
        const res = await fetch(
          `/api/monnify-reserve-account/?userId=${encodeURIComponent(
            currentUser?.id || ''
          )}&email=${encodeURIComponent(currentUser?.email || '')}`,
          { headers: token ? { Authorization: `Bearer ${token}` } : {} }
        );
        const json = await res.json().catch(() => null);
        if (
          active &&
          json?.success &&
          json.data?.accountNumber &&
          json.data.accountNumber !== '6693364852' &&
          (!slicedNin || json.data.accountNumber !== slicedNin)
        ) {
          const tenDigits = String(json.data.accountNumber).slice(-10);
          const acctName = String(
            json.data.accountName || currentUser?.full_name || 'VERIFIED ACCOUNT'
          )
            .toUpperCase()
            .trim();
          setVirtualAccount({
            accountNumber: tenDigits,
            bankName: json.data.bankName || 'Moniepoint',
            accountName: acctName,
          });
          dispatch(
            updateDedicatedAccount({
              accountNumber: tenDigits,
              bankName: json.data.bankName || 'Moniepoint',
              accountName: acctName,
              citizenName: json.data.citizenName,
              accountReference: json.data.accountReference,
              kycStatus: 'verified',
              photo: json.data.photo || '',
            })
          );
        }
      } catch {}
    })();

    return () => {
      active = false;
    };
  }, [
    currentUser?.id,
    currentUser?.email,
    currentUser?.nin,
    currentUser?.full_name,
    currentUser?.monnify_account_number,
    currentUser?.monnify_bank_name,
    currentUser?.monnify_account_name,
    currentUser?.user_metadata?.nin,
    currentUser?.user_metadata?.monnify_account_number,
    currentUser?.user_metadata?.monnify_account_name,
    dispatch,
  ]);

  // Handle Monnify payment return query param on the service route
  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const ref =
      params.get('monnify_ref') ||
      params.get('paymentReference') ||
      params.get('transactionReference');
    if (!ref) return;

    const amt = parseFloat(params.get('amount') || '0');
    const em = params.get('email') || currentUser?.email || '';
    const isDemo = params.get('demo') === '1' ? '&demo=1' : '';

    (async () => {
      setGatewayNotice({
        type: 'warning',
        text: 'Confirming Monnify payment and crediting your wallet...',
      });
      try {
        const res = await fetch(
          `/api/monnify-verify?paymentReference=${encodeURIComponent(
            ref
          )}&email=${encodeURIComponent(em)}&amount=${amt}${isDemo}`
        );
        const data = await res.json().catch(() => ({}));
        if (data?.success && (data.walletCredited || data.paymentStatus === 'PAID')) {
          const nextBal =
            data.newBalance !== null && data.newBalance !== undefined
              ? Number(data.newBalance)
              : walletBalance + Number(data.amountPaid || amt || 0);
          dispatch(updateWalletBalance(nextBal));
          onPaymentConfirmed?.(nextBal);
          setGatewayNotice({
            type: 'success',
            text: `Payment confirmed! Wallet updated to ${formatMoney(nextBal)}. You can now submit ${serviceLabel}.`,
          });
        }
      } catch {}
      window.history.replaceState({}, document.title, window.location.pathname);
    })();
  }, [currentUser?.email, dispatch, onPaymentConfirmed, serviceLabel, walletBalance]);

  const handleLaunchGateway = React.useCallback(
    async (customAmount?: number) => {
      const targetAmt = Math.max(
        100,
        Math.ceil(customAmount ?? payableGatewayAmount)
      );
      setGatewayNotice(null);
      setIsInitializingPay(true);

      try {
        const {
          data: { session },
        } = await supabase.auth.getSession().catch(() => ({ data: { session: null } }));
        const token = session?.access_token;
        const activeEmail = (
          currentUser?.email ||
          session?.user?.email ||
          ''
        ).trim();
        const activeName = (
          currentUser?.full_name ||
          currentUser?.firstname ||
          'Customer'
        ).trim();

        if (!activeEmail) {
          setGatewayNotice({
            type: 'error',
            text: 'Please sign in to fund your wallet before submitting.',
          });
          return;
        }

        const res = await fetch('/api/monnify-initialize', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({
            amount: targetAmt,
            customerEmail: activeEmail,
            customerName: activeName,
            redirectPath,
            mode: 'sdk',
          }),
        });

        const permanentTransferFallback: MonnifyTransferAccount | null = virtualAccount
          ? {
              accountNumber: virtualAccount.accountNumber,
              accountName: virtualAccount.accountName,
              bankName: virtualAccount.bankName,
              amount: targetAmt,
              paymentReference: `DVA_${Date.now()}`,
              transactionReference: '',
              customerEmail: activeEmail,
            }
          : null;

        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data?.success) {
          if (permanentTransferFallback) {
            setCheckoutModalProps({
              isOpen: true,
              checkoutUrl: null,
              transferAccount: permanentTransferFallback,
              paymentReference: permanentTransferFallback.paymentReference,
              amount: targetAmt,
              customerEmail: activeEmail,
            });
            setGatewayNotice({
              type: 'warning',
              text: 'Monnify checkout could not be initialized right now. Showing your permanent Virtual Account for instant wallet funding.',
            });
            return;
          }
          setGatewayNotice({
            type: 'error',
            text:
              data?.error ||
              'Could not initialize Monnify checkout. You can transfer directly to your Dedicated Virtual Account below.',
          });
          return;
        }

        const resolvedRef = data.paymentReference || data.transactionReference || '';
        setCheckoutModalProps({
          isOpen: true,
          checkoutUrl: data.checkoutUrl,
          transferAccount:
            data.transferAccount ||
            (permanentTransferFallback
              ? {
                  ...permanentTransferFallback,
                  paymentReference: resolvedRef || permanentTransferFallback.paymentReference,
                  transactionReference: data.transactionReference || '',
                }
              : null),
          paymentReference: resolvedRef,
          amount: targetAmt,
          customerEmail: activeEmail,
        });
      } catch (err: any) {
        if (virtualAccount) {
          const fallbackRef = `DVA_${Date.now()}`;
          setCheckoutModalProps({
            isOpen: true,
            checkoutUrl: null,
            transferAccount: {
              accountNumber: virtualAccount.accountNumber,
              accountName: virtualAccount.accountName,
              bankName: virtualAccount.bankName,
              amount: targetAmt,
              paymentReference: fallbackRef,
              transactionReference: '',
              customerEmail: String(currentUser?.email || '').trim(),
            },
            paymentReference: fallbackRef,
            amount: targetAmt,
            customerEmail: String(currentUser?.email || '').trim(),
          });
          setGatewayNotice({
            type: 'warning',
            text: 'Showing your permanent Virtual Account for wallet funding.',
          });
          return;
        }
        setGatewayNotice({
          type: 'error',
          text:
            err?.message ||
            'Network error initializing payment gateway. Try again or transfer to your virtual account.',
        });
      } finally {
        setIsInitializingPay(false);
      }
    },
    [
      currentUser?.email,
      currentUser?.firstname,
      currentUser?.full_name,
      payableGatewayAmount,
      redirectPath,
      virtualAccount,
    ]
  );

  // Allow parent form submission to trigger the payment gateway automatically when balance is short
  const lastSignalRef = React.useRef(launchGatewaySignal);
  React.useEffect(() => {
    if (launchGatewaySignal > 0 && launchGatewaySignal !== lastSignalRef.current) {
      lastSignalRef.current = launchGatewaySignal;
      handleLaunchGateway(payableGatewayAmount);
    }
  }, [launchGatewaySignal, handleLaunchGateway, payableGatewayAmount]);

  const handleCopyAcct = () => {
    if (!virtualAccount?.accountNumber) return;
    navigator.clipboard.writeText(virtualAccount.accountNumber);
    setCopiedAcct(true);
    setTimeout(() => setCopiedAcct(false), 2000);
  };

  if (feeAmount <= 0) return null;

  return (
    <div
      className={`rounded-2xl border p-4 shadow-2xs space-y-3 ${
        hasSufficientBalance
          ? 'border-emerald-200 bg-emerald-50/55'
          : 'border-amber-300 bg-amber-50/65'
      }`}
    >
      {/* Top Status Strip */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
        <div className="flex items-start gap-2.5 min-w-0">
          <div
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${
              hasSufficientBalance
                ? 'bg-emerald-100 border-emerald-200 text-[#008751]'
                : 'bg-amber-100 border-amber-200 text-amber-800'
            }`}
          >
            <Wallet className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-extrabold text-gray-900">
                {hasSufficientBalance
                  ? 'Wallet Payment Connected & Ready'
                  : `Fund Wallet or Pay via Virtual Account to Submit`}
              </span>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                  hasSufficientBalance
                    ? 'bg-[#dcfce7] text-[#15803d]'
                    : 'bg-amber-200/80 text-amber-950'
                }`}
              >
                {hasSufficientBalance ? (
                  <>
                    <CheckCircle2 className="h-3 w-3" /> Ready ({formatMoney(feeAmount)})
                  </>
                ) : (
                  <>Shortfall: {formatMoney(shortfallAmount)}</>
                )}
              </span>
            </div>
            <p className="text-[11px] text-gray-600 mt-0.5">
              Wallet Balance: <strong className="text-gray-900">{formatMoney(walletBalance)}</strong>
              {' · '}
              {serviceLabel} Fee: <strong className="text-[#008751]">{formatMoney(feeAmount)}</strong>
              {!hasSufficientBalance &&
                ` · Transfer to your virtual account or pay ${formatMoney(payableGatewayAmount)} via Monnify to unlock submission.`}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => syncWalletBalanceFromServer(false)}
            disabled={isSyncingBalance}
            className="inline-flex items-center gap-1 rounded-lg border border-gray-300 bg-white hover:bg-gray-50 px-3 py-1.5 text-[11px] font-bold text-gray-700 cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`h-3 w-3 ${isSyncingBalance ? 'animate-spin' : ''}`} />
            {isSyncingBalance ? 'Checking...' : hasSufficientBalance ? 'Refresh Balance' : "I've Transferred"}
          </button>

          <button
            type="button"
            onClick={() => handleLaunchGateway(payableGatewayAmount)}
            disabled={isInitializingPay}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-[11px] font-bold shadow-2xs transition-colors cursor-pointer disabled:opacity-60 ${
              hasSufficientBalance
                ? 'border border-emerald-300 bg-white hover:bg-emerald-50 text-[#008751]'
                : 'bg-[#008751] hover:bg-[#007043] text-white'
            }`}
          >
            {isInitializingPay ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Connecting Monnify...
              </>
            ) : (
              <>
                <CreditCard className="h-3.5 w-3.5" />
                {hasSufficientBalance
                  ? 'Top Up Wallet'
                  : `Pay ${formatMoney(payableGatewayAmount)} via Monnify`}
              </>
            )}
          </button>
        </div>
      </div>

      {/* Dedicated Virtual Account Transfer Strip (shown when wallet is short or expanded) */}
      {(!hasSufficientBalance || !compact) && (
        <div className="rounded-xl border border-black/10 bg-white px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          {virtualAccount ? (
            <>
              <div className="flex items-center gap-2.5 min-w-0">
                <Landmark className="h-4 w-4 text-[#008751] shrink-0" />
                <div className="text-[11px] text-gray-700 min-w-0">
                  <span className="font-bold text-gray-900">Dedicated Virtual Account:</span>{' '}
                  <span className="font-semibold text-[#008751]">{virtualAccount.bankName}</span>
                  {' · '}
                  <code className="font-mono font-black text-xs text-gray-900 bg-gray-100 px-1.5 py-0.5 rounded">
                    {virtualAccount.accountNumber}
                  </code>
                  {' · '}
                  <span className="text-gray-500 uppercase truncate">{virtualAccount.accountName}</span>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleCopyAcct}
                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-2.5 py-1 text-[11px] font-bold text-[#008751] cursor-pointer"
                >
                  {copiedAcct ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                  {copiedAcct ? 'Copied' : 'Copy Acc No.'}
                </button>
                <Link
                  href="/fund"
                  className="text-[11px] font-bold text-gray-500 hover:text-[#008751] underline underline-offset-2"
                >
                  Fund Page
                </Link>
              </div>
            </>
          ) : (
            <div className="w-full flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[11px] text-gray-700">
                <Sparkles className="h-4 w-4 text-amber-600 shrink-0" />
                <span>
                  Activate your permanent Moniepoint Virtual Account (one-time NIN KYC) or pay directly via Monnify Gateway above.
                </span>
              </div>
              <button
                type="button"
                onClick={() => setIsKycModalOpen(true)}
                className="shrink-0 inline-flex items-center gap-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-gray-950 px-3 py-1.5 text-[11px] font-black cursor-pointer"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                Activate Virtual Account
              </button>
            </div>
          )}
        </div>
      )}

      {gatewayNotice && (
        <div
          className={`rounded-xl border px-3 py-2 text-xs font-semibold ${
            gatewayNotice.type === 'success'
              ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
              : gatewayNotice.type === 'warning'
                ? 'border-amber-300 bg-amber-50 text-amber-900'
                : 'border-red-300 bg-red-50 text-red-700'
          }`}
        >
          {gatewayNotice.text}
        </div>
      )}

      {/* Embedded Monnify Gateway Checkout & Bank Transfer Modal */}
      {checkoutModalProps && (
        <MonnifyCheckoutModal
          isOpen={checkoutModalProps.isOpen}
          onClose={() => setCheckoutModalProps(null)}
          checkoutUrl={checkoutModalProps.checkoutUrl}
          transferAccount={checkoutModalProps.transferAccount}
          paymentReference={checkoutModalProps.paymentReference}
          amount={checkoutModalProps.amount}
          customerEmail={checkoutModalProps.customerEmail}
          onPaymentSuccess={async (amountPaid, newBalance) => {
            const resolvedBal =
              newBalance !== undefined && newBalance !== null
                ? Number(newBalance)
                : walletBalance + Number(amountPaid || checkoutModalProps.amount || 0);
            dispatch(updateWalletBalance(resolvedBal));
            onPaymentConfirmed?.(resolvedBal);
            setGatewayNotice({
              type: 'success',
              text: `Payment of ${formatMoney(amountPaid || checkoutModalProps.amount)} confirmed! Wallet balance is now ${formatMoney(resolvedBal)} — click Submit to finish.`,
            });
            await syncWalletBalanceFromServer(true);
          }}
        />
      )}

      {/* Permanent Virtual Account Activation Modal */}
      <NinKycModal
        isOpen={isKycModalOpen}
        onClose={() => setIsKycModalOpen(false)}
        onSuccess={(newAcct) => {
          const officialName = String(
            newAcct.accountName || currentUser?.full_name || 'VERIFIED ACCOUNT'
          )
            .toUpperCase()
            .trim();
          setVirtualAccount({
            accountNumber: String(newAcct.accountNumber).slice(-10),
            bankName: newAcct.bankName || 'Moniepoint',
            accountName: officialName,
          });
          dispatch(
            updateDedicatedAccount({
              accountNumber: String(newAcct.accountNumber).slice(-10),
              bankName: newAcct.bankName || 'Moniepoint',
              accountName: officialName,
              citizenName: newAcct.citizenName,
              accountReference: newAcct.accountReference,
              kycStatus: 'verified',
              photo: newAcct.photo,
              nin: newAcct.nin,
            })
          );
          setGatewayNotice({
            type: 'success',
            text: `Virtual account ${newAcct.accountNumber} (${newAcct.bankName}) activated! Transfer funds anytime or pay via Monnify Gateway.`,
          });
        }}
      />
    </div>
  );
}
