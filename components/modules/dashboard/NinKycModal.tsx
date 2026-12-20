'use client';

import * as React from 'react';
import Link from 'next/link';
import { ShieldCheck, X, AlertCircle, CheckCircle2, Lock, Landmark, Sparkles, CreditCard, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/atoms/Button';
import { Input } from '@/components/ui/atoms/Input';
import { useAppDispatch, useAppSelector } from '@/redux/hooks';
import { updateWalletBalance } from '@/redux/slices/authSlice';
import { supabase } from '@/lib/supabase/client';
import { MonnifyCheckoutModal, MonnifyTransferAccount } from '@/components/modules/fund/MonnifyCheckoutModal';

interface NinKycModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (data: {
    accountNumber: string;
    bankName: string;
    accountName: string;
    citizenName?: string;
    accountReference?: string;
    photo?: string;
    nin?: string;
  }) => void;
}

export function NinKycModal({ isOpen, onClose, onSuccess }: NinKycModalProps) {
  const dispatch = useAppDispatch();
  const currentUser = useAppSelector((state) => state.auth.currentUser);
  const [nin, setNin] = React.useState('');
  const [consent, setConsent] = React.useState(false);
  const [loading, setLoading] = React.useState(false);
  const [isFunding, setIsFunding] = React.useState(false);
  const [fundingAmount, setFundingAmount] = React.useState(1000);
  const [error, setError] = React.useState<string | null>(null);
  const [checkoutModalProps, setCheckoutModalProps] = React.useState<{
    isOpen: boolean;
    checkoutUrl?: string | null;
    transferAccount?: MonnifyTransferAccount | null;
    paymentReference: string;
    amount: number;
    customerEmail: string;
  } | null>(null);

  const handleDirectFund = async (amtToFund: number = 1000) => {
    setIsFunding(true);
    setError(null);
    try {
      const { data: sessionData } = await supabase.auth.getSession().catch(() => ({ data: { session: null } }));
      const token = sessionData?.session?.access_token;

      const activeEmail = (currentUser?.email || sessionData?.session?.user?.email || '').trim();
      const activeName = (currentUser?.full_name || currentUser?.firstname || sessionData?.session?.user?.user_metadata?.full_name || 'Customer').trim();

      const res = await fetch('/api/monnify-initialize', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          amount: amtToFund,
          customerEmail: activeEmail,
          customerName: activeName,
          redirectPath: '/dashboard',
          mode: 'sdk',
        }),
      });

      const json = await res.json().catch(() => ({}));

      if (json?.success && (json?.checkoutUrl || json?.transferAccount)) {
        setIsFunding(false);
        setCheckoutModalProps({
          isOpen: true,
          checkoutUrl: json.checkoutUrl,
          transferAccount: json.transferAccount,
          paymentReference: json.transactionReference || json.paymentReference,
          amount: amtToFund,
          customerEmail: activeEmail,
        });
        return;
      }

      setError(json?.error || 'Failed to initialize Monnify checkout session. Please try again.');
    } catch (err: any) {
      console.warn('Direct funding session notice:', err);
      setError(err?.message || 'Network error initializing payment gateway.');
    } finally {
      setIsFunding(false);
    }
  };

  // Normal role-based NIN verification pricing (Admin: ₦100, Agent: ₦150, Operator: ₦200)
  const normalizedEmail = (currentUser?.email || '').toLowerCase().trim();
  const isAdmin = normalizedEmail === 'brinoekanem@gmail.com' || currentUser?.role === 'admin';
  const isAgent = !isAdmin && currentUser?.role === 'agent';
  const verificationFee = isAdmin ? 100 : isAgent ? 150 : 200;
  const walletBalance = Number(currentUser?.wallet_balance || 0);
  const hasSufficientBalance = walletBalance >= verificationFee;

  // Whenever modal opens, refresh real-time wallet balance from Supabase
  // ensuring instant accurate display if the user recently funded
  React.useEffect(() => {
    if (!isOpen) return;
    const uid = currentUser?.id;
    const uEmail = currentUser?.email;
    if (!uid && !uEmail) return;
    if (uid === '00000000-0000-0000-0000-000000000001' || uid === 'dev-local-user-id') {
      return;
    }

    (async () => {
      try {
        let query = supabase.from('users').select('wallet_balance');
        if (uid) {
          query = query.eq('id', uid);
        } else if (uEmail) {
          query = query.ilike('email', uEmail);
        }
        const { data } = await query.maybeSingle();
        if (data && data.wallet_balance !== undefined && data.wallet_balance !== null) {
          const fresh = Number(data.wallet_balance);
          if (!isNaN(fresh)) {
            dispatch(updateWalletBalance(fresh));
          }
        }
      } catch (e) {
        console.warn('Could not refresh wallet balance on modal open:', e);
      }
    })();
  }, [isOpen, currentUser?.id, currentUser?.email, dispatch]);

  if (!isOpen) return null;

  const handleNinChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value.replace(/\D/g, '').slice(0, 11);
    setNin(val);
    if (error) setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (nin.length !== 11) {
      setError('Please enter a valid 11-digit National Identity Number (NIN).');
      return;
    }
    if (!consent) {
      setError('You must accept the identity verification consent to proceed.');
      return;
    }
    if (!hasSufficientBalance) {
      setError(`Insufficient wallet balance. You need ₦${verificationFee.toLocaleString()} to verify.`);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const { data: sessionData } = await supabase.auth.getSession().catch(() => ({ data: { session: null } }));
      const token = sessionData?.session?.access_token;

      const res = await fetch('/api/monnify-reserve-account/', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          nin,
          userId: currentUser?.id,
          customerEmail: currentUser?.email,
          customerName: currentUser?.full_name || currentUser?.firstname,
          walletBalance: currentUser?.wallet_balance,
        }),
      });

      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Failed to activate dedicated virtual account.');
      }

      if (json.new_balance !== undefined) {
        dispatch(updateWalletBalance(json.new_balance));
      }

      const verifiedPhoto = json.data?.photo || currentUser?.nin_photo || currentUser?.photo || undefined;
      const verifiedPayload = {
        ...json.data,
        nin,
        kycStatus: 'verified',
        userId: currentUser?.id,
        email: currentUser?.email,
        photo: verifiedPhoto,
      };

      if (typeof window !== 'undefined' && currentUser?.id) {
        localStorage.removeItem('nin_verified_photo');
        localStorage.removeItem('nin_verified_data');
        localStorage.setItem(`nin_verified_data_${currentUser.id}`, JSON.stringify(verifiedPayload));
      }

      onSuccess(verifiedPayload);
      onClose();
    } catch (err: any) {
      setError(err.message || 'Verification failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-150">
      <div
        className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-gray-100 overflow-hidden relative"
        role="dialog"
        aria-modal="true"
      >
        {/* Modal Header */}
        <div className="bg-gradient-to-r from-emerald-800 to-[#008751] p-5 text-white relative">
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className="absolute top-4 right-4 p-1 rounded-full text-white/80 hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-white/15 flex items-center justify-center border border-white/20 shrink-0">
              <Landmark className="h-5 w-5 text-white" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white flex items-center gap-1.5">
                <span>Activate Dedicated Account</span>
                <Sparkles className="h-4 w-4 text-emerald-200" />
              </h3>
              <p className="text-xs text-white/80">Permanent 24/7 bank transfer account</p>
            </div>
          </div>
        </div>

        {/* Modal Body */}
        <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-4">
          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1">
              11-Digit National Identity Number (NIN) <span className="text-red-500">*</span>
            </label>
            <div className="relative">
              <Input
                type="text"
                inputMode="numeric"
                placeholder="e.g. 20251304008"
                value={nin}
                onChange={handleNinChange}
                disabled={loading}
                className="font-mono text-base tracking-wider pr-14"
                maxLength={11}
                required
              />
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-gray-400">
                {nin.length}/11
              </span>
            </div>
            <p className="text-[11px] text-gray-500 mt-1">
              Used strictly to reserve your dedicated account with Central Bank of Nigeria (CBN) compliance.
            </p>
          </div>

          {/* Privacy & Regulatory Box */}
          <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-100 text-[11px] text-emerald-900 space-y-1.5">
            <div className="flex items-center gap-1.5 font-bold text-emerald-950">
              <ShieldCheck className="h-4 w-4 text-emerald-700 shrink-0" />
              <span>NDPA 2023 &amp; CBN Regulatory Protection</span>
            </div>
            <p className="leading-relaxed text-emerald-900/90">
              In compliance with CBN Virtual Account regulations and the Nigeria Data Protection Act 2023, your NIN is transmitted securely and is <strong>never permanently stored</strong> on our servers.
            </p>
          </div>

          {/* Verification Fee & Wallet Balance */}
          <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-200/90 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-gray-500 font-medium">Verification Fee:</span>
              <span className="font-bold text-gray-900">₦{verificationFee.toLocaleString()}</span>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-gray-500 font-medium">Your Wallet Balance:</span>
              <span className={`font-bold ${hasSufficientBalance ? 'text-emerald-700' : 'text-red-600'}`}>
                ₦{walletBalance.toLocaleString()}
              </span>
            </div>
            {!hasSufficientBalance && (
              <div className="pt-2 border-t border-gray-200 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] text-red-600 font-semibold">
                    Insufficient balance. Please fund wallet.
                  </span>
                  <button
                    type="button"
                    onClick={() => handleDirectFund(fundingAmount)}
                    disabled={isFunding || loading}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-black bg-amber-400 hover:bg-amber-300 text-gray-950 transition-all shadow-xs active:scale-95 cursor-pointer disabled:opacity-50"
                  >
                    {isFunding ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-gray-950" />
                        <span>Connecting to Monnify...</span>
                      </>
                    ) : (
                      <>
                        <CreditCard className="h-3.5 w-3.5 text-gray-950" />
                        <span>Fund ₦{fundingAmount.toLocaleString()} &rarr;</span>
                      </>
                    )}
                  </button>
                </div>
                {/* Fast Preset Chips */}
                <div className="flex items-center gap-1.5 pt-0.5">
                  <span className="text-[10px] text-gray-400 font-medium">Quick top-up:</span>
                  {[100, 500, 1000, 2000].map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => {
                        setFundingAmount(amt);
                        handleDirectFund(amt);
                      }}
                      disabled={isFunding || loading}
                      className={`text-[10px] px-2 py-0.5 rounded-md font-bold transition-all cursor-pointer ${fundingAmount === amt
                        ? 'bg-emerald-700 text-white shadow-xs'
                        : 'bg-gray-100 hover:bg-gray-200 text-gray-700'
                        }`}
                    >
                      ₦{amt.toLocaleString()}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Consent Checkbox */}
          <label className="flex items-start gap-2.5 cursor-pointer text-xs text-gray-700 select-none">
            <input
              type="checkbox"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
              disabled={loading}
              className="mt-0.5 h-4 w-4 rounded border-gray-300 text-emerald-600 focus:ring-emerald-500"
            />
            <span>
              I authorize OFONITECH SOLUTIONZ to debit ₦{verificationFee.toLocaleString()} and verify my NIN to activate my dedicated bank account.
            </span>
          </label>

          {error && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 flex items-start gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 text-red-600 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Action Buttons */}
          <div className="pt-2 flex items-center gap-3">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={loading}
              className="w-1/3"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={loading || nin.length !== 11 || !consent || !hasSufficientBalance}
              className="w-2/3 bg-[#008751] hover:bg-[#007043] text-white font-bold"
            >
              {loading
                ? 'Verifying & Activating...'
                : !hasSufficientBalance
                  ? `Insufficient Balance (₦${walletBalance.toLocaleString()})`
                  : `Pay ₦${verificationFee.toLocaleString()} & Activate`}
            </Button>
          </div>
        </form>
      </div>

      {/* Embedded Live Monnify Checkout Window (Image 3) */}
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
            } else if (
              currentUser?.id === '00000000-0000-0000-0000-000000000001' ||
              currentUser?.id === 'dev-local-user-id'
            ) {
              dispatch(updateWalletBalance(Number(currentUser?.wallet_balance || 0) + Number(amountPaid || 0)));
            }
            // Fetch fresh balance from Supabase for real accounts
            const uEmail = currentUser?.email || checkoutModalProps.customerEmail;
            if (
              uEmail &&
              currentUser?.id !== '00000000-0000-0000-0000-000000000001' &&
              currentUser?.id !== 'dev-local-user-id'
            ) {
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
