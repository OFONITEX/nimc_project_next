'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  Copy,
  Check,
  CreditCard,
  MessageCircle,
  ExternalLink,
  ShieldCheck,
  Sparkles,
  ArrowRight,
  Loader2,
} from 'lucide-react';
import { useAppDispatch, useAppSelector } from '@/redux/hooks';
import { updateDedicatedAccount, updateWalletBalance } from '@/redux/slices/authSlice';
import { formatMoney } from '@/helpers/format/formatMoney';
import { Button } from '@/components/ui/atoms/Button';
import { Badge } from '@/components/ui/atoms/Badge';
import { NinKycModal } from './NinKycModal';
import { supabase } from '@/lib/supabase/client';
import { MonnifyCheckoutModal, MonnifyTransferAccount } from '@/components/modules/fund/MonnifyCheckoutModal';

interface DedicatedAccountCardProps {
  compact?: boolean;
}

export function DedicatedAccountCard({ compact = false }: DedicatedAccountCardProps) {
  const dispatch = useAppDispatch();
  const currentUser = useAppSelector((state) => state.auth.currentUser);

  const [isLoading, setIsLoading] = React.useState(false);
  const [isFundingDirect, setIsFundingDirect] = React.useState(false);
  const [copied, setCopied] = React.useState(false);
  const [isModalOpen, setIsModalOpen] = React.useState(false);
  const [checkoutModalProps, setCheckoutModalProps] = React.useState<{
    isOpen: boolean;
    checkoutUrl?: string | null;
    transferAccount?: MonnifyTransferAccount | null;
    paymentReference: string;
    amount: number;
    customerEmail: string;
  } | null>(null);
  const [accountData, setAccountData] = React.useState<{
    accountNumber: string;
    bankName: string;
    accountName: string;
    accountReference?: string;
    kycStatus?: string;
    photo?: string;
  } | null>(null);

  // Initial resolution from Redux user state
  React.useEffect(() => {
    const storedVerified = typeof window !== 'undefined' && currentUser?.id ? (() => {
      try {
        localStorage.removeItem('nin_verified_photo');
        localStorage.removeItem('nin_verified_data');
        const raw = localStorage.getItem(`nin_verified_data_${currentUser.id}`);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        // Strictly scoped to the currently authenticated user!
        if (!currentUser?.id && !currentUser?.email) return null;
        if (currentUser?.id && (!parsed.userId || parsed.userId !== currentUser.id)) {
          return null;
        }
        if (currentUser?.email && (!parsed.email || parsed.email.toLowerCase() !== currentUser.email.toLowerCase())) {
          return null;
        }
        // Reject legacy sliced NIN
        if (parsed.nin && parsed.accountNumber && parsed.accountNumber === String(parsed.nin).slice(-10)) {
          return null;
        }
        return parsed;
      } catch { return null; }
    })() : null;

    const cleanNin = String(
      currentUser?.nin ||
      currentUser?.user_metadata?.nin ||
      (storedVerified ? storedVerified.nin : '')
    ).replace(/\D/g, '').trim();

    const slicedNin = cleanNin.length >= 10 ? cleanNin.slice(-10) : '';

    // Check for authentic provisioned account number (MUST NOT be the sliced NIN)
    const authenticAcct =
      (currentUser?.monnify_account_number && currentUser.monnify_account_number !== slicedNin && currentUser.monnify_account_number !== '6693364852'
        ? currentUser.monnify_account_number
        : null) ||
      (currentUser?.user_metadata?.monnify_account_number && currentUser.user_metadata.monnify_account_number !== slicedNin && currentUser.user_metadata.monnify_account_number !== '6693364852'
        ? currentUser.user_metadata.monnify_account_number
        : null) ||
      (storedVerified?.accountNumber && storedVerified.accountNumber !== slicedNin && storedVerified.accountNumber !== '6693364852'
        ? storedVerified.accountNumber
        : null);

    const isVerified = Boolean(
      authenticAcct && (currentUser?.user_metadata?.nin_verified || currentUser?.kyc_status === 'verified' || storedVerified?.kycStatus === 'verified')
    );

    // If this specific user is NOT verified or has no authentic account, reset accountData to null
    if (!isVerified || !authenticAcct) {
      setAccountData(null);
    } else {
      const tenDigits = authenticAcct.slice(-10);
      const cachedOfficialName =
        currentUser?.monnify_account_name ||
        currentUser?.user_metadata?.monnify_account_name ||
        (storedVerified?.accountName && !/\bMYNINVERIFY$/i.test(String(storedVerified.accountName).trim())
          ? storedVerified.accountName
          : '') ||
        currentUser?.full_name ||
        'VERIFIED ACCOUNT';

      setAccountData({
        accountNumber: tenDigits,
        bankName: currentUser?.monnify_bank_name || storedVerified?.bankName || 'Moniepoint',
        accountName: String(cachedOfficialName).toUpperCase().trim(),
        accountReference: currentUser?.monnify_account_reference || storedVerified?.accountReference || `MNV_${tenDigits}`,
        kycStatus: 'verified',
        photo:
          currentUser?.nin_photo ||
          currentUser?.photo ||
          currentUser?.user_metadata?.nin_photo ||
          currentUser?.user_metadata?.photo ||
          storedVerified?.photo,
      });
      setIsModalOpen(false);
    }

    if (currentUser?.id || currentUser?.email) {
      setIsLoading(true);
      (async () => {
        try {
          const { data: sessionData } = await supabase.auth.getSession().catch(() => ({ data: { session: null } }));
          const token = sessionData?.session?.access_token;
          const fetchUrl = `/api/monnify-reserve-account/?userId=${encodeURIComponent(currentUser?.id || '')}&email=${encodeURIComponent(currentUser?.email || '')}`;
          const res = await fetch(fetchUrl, {
            headers: token ? { Authorization: `Bearer ${token}` } : {},
          });
          const json = await res.json().catch(() => null);
          if (
            json?.success &&
            json.data?.accountNumber &&
            json.data.accountNumber !== '6693364852' &&
            (!slicedNin || json.data.accountNumber !== slicedNin)
          ) {
            const tenDigits = json.data.accountNumber.slice(-10);
            const officialName = String(
              json.data.accountName ||
              currentUser?.monnify_account_name ||
              currentUser?.full_name ||
              'VERIFIED ACCOUNT'
            ).toUpperCase().trim();

            const updated = {
              ...json.data,
              accountNumber: tenDigits,
              bankName: json.data.bankName || 'Moniepoint',
              accountName: officialName,
              kycStatus: 'verified',
              email: currentUser?.email,
              userId: currentUser?.id,
            };
            setAccountData(updated);
            if (typeof window !== 'undefined' && currentUser?.id) {
              localStorage.removeItem('nin_verified_photo');
              localStorage.removeItem('nin_verified_data');
              localStorage.setItem(`nin_verified_data_${currentUser.id}`, JSON.stringify(updated));
            }
            dispatch(
              updateDedicatedAccount({
                accountNumber: tenDigits,
                bankName: json.data.bankName || 'Moniepoint',
                accountName: officialName,
                citizenName: json.data.citizenName,
                accountReference: json.data.accountReference,
                kycStatus: 'verified',
                photo: json.data.photo || '',
              })
            );
            setIsModalOpen(false);
          } else if (!authenticAcct && !storedVerified?.accountNumber && !currentUser?.monnify_account_number) {
            // Never wipe out an already active account
            setAccountData((prev) => (prev?.accountNumber ? prev : null));
          }
        } catch (err) {
          console.warn('Dedicated account fetch error:', err);
        } finally {
          setIsLoading(false);
        }
      })();
    }
  }, [currentUser?.id, currentUser?.nin, currentUser?.user_metadata?.nin, currentUser?.monnify_account_number, currentUser?.kyc_status, dispatch]);

  const handleDirectFund = async (amt = 1000) => {
    setIsFundingDirect(true);
    try {
      const { data: sessionData } = await supabase.auth.getSession().catch(() => ({ data: { session: null } }));
      const token = sessionData?.session?.access_token;
      const activeEmail = (currentUser?.email || sessionData?.session?.user?.email || '').trim();
      const activeName = (currentUser?.full_name || currentUser?.firstname || 'Customer').trim();

      const res = await fetch('/api/monnify-initialize', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          amount: amt,
          customerEmail: activeEmail,
          customerName: activeName,
          redirectPath: '/dashboard',
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (data?.success && (data?.checkoutUrl || data?.transferAccount)) {
        setIsFundingDirect(false);
        setCheckoutModalProps({
          isOpen: true,
          checkoutUrl: data.checkoutUrl,
          transferAccount: data.transferAccount,
          paymentReference: data.transactionReference || data.paymentReference,
          amount: amt,
          customerEmail: activeEmail,
        });
        return;
      }
    } catch {}
    setIsFundingDirect(false);
    window.location.href = `/fund?amount=${amt}&auto=1`;
  };

  const handleCopy = () => {
    if (!accountData?.accountNumber) return;
    navigator.clipboard.writeText(accountData.accountNumber);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleKycSuccess = (newAcct: {
    accountNumber: string;
    bankName: string;
    accountName: string;
    citizenName?: string;
    accountReference?: string;
    photo?: string;
    nin?: string;
  }) => {
    const officialName = String(
      newAcct.accountName || currentUser?.full_name || 'VERIFIED ACCOUNT'
    ).toUpperCase().trim();

    const verifiedAcct = {
      ...newAcct,
      accountName: officialName,
      bankName: newAcct.bankName || 'Moniepoint',
      kycStatus: 'verified',
      email: currentUser?.email,
      userId: currentUser?.id,
    };
    setAccountData(verifiedAcct);
    if (typeof window !== 'undefined' && currentUser?.id) {
      localStorage.removeItem('nin_verified_photo');
      localStorage.removeItem('nin_verified_data');
      localStorage.setItem(`nin_verified_data_${currentUser.id}`, JSON.stringify(verifiedAcct));
    }
    dispatch(
      updateDedicatedAccount({
        accountNumber: verifiedAcct.accountNumber,
        bankName: verifiedAcct.bankName,
        accountName: officialName,
        citizenName: newAcct.citizenName,
        accountReference: verifiedAcct.accountReference,
        kycStatus: 'verified',
        photo: verifiedAcct.photo,
        nin: verifiedAcct.nin,
      })
    );
    setIsModalOpen(false);
  };

  const walletBalance = Number(currentUser?.wallet_balance || 0);
  const hasActiveAccount = Boolean(accountData?.accountNumber && accountData.accountNumber !== '6693364852');
  const isNinVerified = Boolean(
    currentUser?.user_metadata?.nin_verified ||
    (currentUser?.nin && String(currentUser.nin).replace(/\D/g, '').length === 11) ||
    (accountData?.accountNumber && accountData.kycStatus === 'verified') ||
    Boolean(currentUser?.nin_photo || currentUser?.photo || currentUser?.user_metadata?.nin_photo)
  );
  const cardPhoto = (hasActiveAccount || isNinVerified)
    ? (accountData?.photo ||
       currentUser?.nin_photo ||
       currentUser?.photo ||
       currentUser?.user_metadata?.nin_photo ||
       currentUser?.user_metadata?.photo ||
       null)
    : null;

  return (
    <div className="space-y-2.5 sm:space-y-3">
      {/* ── 1. Main Green Wallet & Virtual Account Card ── */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#004d2e] via-[#006e3d] to-[#008751] text-white p-4 sm:p-5 shadow-lg border border-emerald-400/20">
        {/* Prompt Banner for existing accounts without verified NIN */}
        {!hasActiveAccount && (
          <div className="rounded-xl bg-black/25 border border-amber-400/40 p-2.5 sm:p-3 mb-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-amber-200 backdrop-blur-xs">
            <div className="flex items-start gap-2 min-w-0">
              <Sparkles className="h-4 w-4 text-amber-300 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <div className="text-xs font-black text-white">
                  Action Required: Verify NIN to Get Unique Account
                </div>
                <div className="text-[10px] sm:text-[11px] text-amber-100/90 leading-relaxed mt-0.5">
                  Verify your 11-digit NIN to activate your permanent, dedicated Moniepoint virtual bank account for instant 24/7 deposits.
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsModalOpen(true)}
              className="shrink-0 px-3.5 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-gray-950 font-black text-xs transition-all shadow-xs active:scale-95 cursor-pointer whitespace-nowrap"
            >
              Verify NIN Now
            </button>
          </div>
        )}

        {/* Middle Section: Bank Details (Left) & Wallet Balance (Right) */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          {/* Account Details */}
          <div className="space-y-1 min-w-0">
            <div className="text-xs text-emerald-100/90">
              Bank:{' '}
              <strong className="font-bold text-white uppercase tracking-wide">
                {accountData?.bankName || 'Moniepoint'}
              </strong>
            </div>
            <div className="text-xs text-emerald-100/90 flex items-center gap-1.5 truncate max-w-sm">
              <span>Name:</span>
              <strong className="font-bold text-white uppercase truncate">
                {accountData?.accountName ||
                  (currentUser?.user_metadata?.nin_citizen_name || currentUser?.full_name || 'VERIFIED CITIZEN').toUpperCase()}
              </strong>
            </div>
            <div className="text-xs text-emerald-100/90 flex items-center gap-1.5 flex-wrap">
              <span>Account:</span>
              {hasActiveAccount ? (
                <span className="font-mono font-bold text-xs sm:text-sm text-white underline underline-offset-2 tracking-wider">
                  {accountData?.accountNumber}
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => setIsModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-amber-400 text-gray-950 font-black text-[11px] hover:bg-amber-300 transition-all shadow-xs active:scale-95 cursor-pointer"
                >
                  <ShieldCheck className="h-3 w-3 text-emerald-900" />
                  <span>Verify NIN to Activate &rarr;</span>
                </button>
              )}
            </div>
          </div>

          {/* Wallet Balance */}
          <div className="sm:text-right shrink-0">
            <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-200/90 mb-0.5">
              WALLET BALANCE
            </div>
            <div className="text-xl sm:text-2xl font-black text-white tracking-tight">
              {formatMoney(walletBalance)}
            </div>
          </div>
        </div>

        {/* Bottom Actions: Copy Acc. and Fund Buttons */}
        <div className="flex items-center gap-2.5">
          {hasActiveAccount ? (
            <button
              type="button"
              onClick={handleCopy}
              className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-white text-[#006e3d] hover:bg-emerald-50 font-bold text-xs shadow-xs transition-all active:scale-95 cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                  <span className="text-emerald-700">Copied!</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5 text-[#006e3d]" />
                  <span>Copy Acc.</span>
                </>
              )}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setIsModalOpen(true)}
              className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-gray-950 font-black text-xs shadow-xs transition-all active:scale-95 cursor-pointer"
            >
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-900" />
              <span>Verify NIN &amp; Get Account</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => handleDirectFund(1000)}
            disabled={isFundingDirect}
            className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-5 py-2 rounded-lg bg-white text-[#006e3d] hover:bg-emerald-50 font-bold text-xs shadow-xs transition-all active:scale-95 cursor-pointer disabled:opacity-60"
          >
            {isFundingDirect ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#006e3d]" />
                <span>Connecting...</span>
              </>
            ) : (
              <>
                <CreditCard className="h-3.5 w-3.5 text-[#006e3d]" />
                <span>Fund</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* ── 2. Green Banner: Join WhatsApp Group ── */}
      <div className="rounded-2xl bg-[#063321] border border-[#095738] p-3 sm:p-3.5 flex items-center justify-between gap-3 text-white shadow-xs">
        <div className="min-w-0">
          <h4 className="text-xs sm:text-sm font-bold text-white tracking-tight truncate">
            Join Our WhatsApp Group
          </h4>
          <p className="text-[11px] text-emerald-300/80 line-clamp-1">
            Service updates &amp; announcements
          </p>
        </div>

        <a
          href="https://chat.whatsapp.com/C24uhm6SF6qB3Vbf9X9AXL"
          target="_blank"
          rel="noopener noreferrer"
          className="shrink-0 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-white hover:bg-gray-100 text-[#063321] font-bold text-xs shadow-xs transition-all active:scale-95 cursor-pointer whitespace-nowrap"
        >
          <span>Join</span>
          <MessageCircle className="h-3.5 w-3.5 text-[#25D366] fill-[#25D366]" />
        </a>
      </div>

      {/* ── NIN KYC Verification Modal ── */}
      <NinKycModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSuccess={handleKycSuccess}
      />

      {/* ── Direct Monnify Checkout Modal (Image 3) ── */}
      {checkoutModalProps && (
        <MonnifyCheckoutModal
          isOpen={checkoutModalProps.isOpen}
          onClose={() => setCheckoutModalProps(null)}
          checkoutUrl={checkoutModalProps.checkoutUrl}
          transferAccount={checkoutModalProps.transferAccount}
          paymentReference={checkoutModalProps.paymentReference}
          amount={checkoutModalProps.amount}
          customerEmail={checkoutModalProps.customerEmail}
          onPaymentSuccess={(amountPaid, newBal) => {
            if (newBal !== undefined && newBal !== null) {
              dispatch(updateWalletBalance(newBal));
            }
            const uEmail = currentUser?.email || checkoutModalProps.customerEmail;
            if (uEmail) {
              supabase
                .from('users')
                .select('wallet_balance')
                .ilike('email', uEmail)
                .maybeSingle()
                .then(({ data }) => {
                  if (data && data.wallet_balance !== undefined) {
                    dispatch(updateWalletBalance(Number(data.wallet_balance)));
                  }
                });
            }
          }}
        />
      )}
    </div>
  );
}
