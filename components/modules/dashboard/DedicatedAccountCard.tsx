'use client';

import * as React from 'react';
import {
  Landmark,
  Copy,
  Check,
  Zap,
  ShieldCheck,
  Sparkles,
  ArrowRight,
  Info,
} from 'lucide-react';
import { useAppDispatch, useAppSelector } from '@/redux/hooks';
import { updateDedicatedAccount } from '@/redux/slices/authSlice';
import { Button } from '@/components/ui/atoms/Button';
import { Badge } from '@/components/ui/atoms/Badge';
import { NinKycModal } from './NinKycModal';

interface DedicatedAccountCardProps {
  compact?: boolean;
}

export function DedicatedAccountCard({ compact = false }: DedicatedAccountCardProps) {
  const dispatch = useAppDispatch();
  const currentUser = useAppSelector((state) => state.auth.currentUser);

  const [isLoading, setIsLoading] = React.useState(false);
  const [copied, setCopied] = React.useState(false);
  const [isModalOpen, setIsModalOpen] = React.useState(false);
  const [accountData, setAccountData] = React.useState<{
    accountNumber: string;
    bankName: string;
    accountName: string;
    accountReference?: string;
    kycStatus?: string;
  } | null>(null);

  // 1. Initial resolution from Redux user state
  React.useEffect(() => {
    if (currentUser?.monnify_account_number) {
      setAccountData({
        accountNumber: currentUser.monnify_account_number,
        bankName: currentUser.monnify_bank_name || 'Wema Bank',
        accountName: `OFONITECH / ${(currentUser.full_name || currentUser.firstname || currentUser.email.split('@')[0] || 'CUSTOMER').toUpperCase()}`,
        accountReference: currentUser.monnify_account_reference,
        kycStatus: currentUser.kyc_status || 'verified',
      });
      return;
    }

    // 2. Query API endpoint if not in state
    if (currentUser?.id) {
      setIsLoading(true);
      fetch('/api/monnify-reserve-account')
        .then((res) => res.json())
        .then((res) => {
          if (res.success && res.hasAccount && res.data?.accountNumber) {
            setAccountData(res.data);
            dispatch(
              updateDedicatedAccount({
                accountNumber: res.data.accountNumber,
                bankName: res.data.bankName,
                accountReference: res.data.accountReference,
                kycStatus: res.data.kycStatus,
              })
            );
          }
        })
        .catch((err) => {
          console.warn('Dedicated account fetch error:', err);
        })
        .finally(() => {
          setIsLoading(false);
        });
    }
  }, [currentUser?.id, currentUser?.monnify_account_number, dispatch]);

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
    accountReference?: string;
  }) => {
    setAccountData({
      ...newAcct,
      kycStatus: 'verified',
    });
    dispatch(
      updateDedicatedAccount({
        accountNumber: newAcct.accountNumber,
        bankName: newAcct.bankName,
        accountReference: newAcct.accountReference,
        kycStatus: 'verified',
      })
    );
  };

  // Format account number with space for readability: "701 234 5678"
  const formattedAcctNum = accountData?.accountNumber
    ? accountData.accountNumber.replace(/(\d{3})(\d{3})(\d{4})/, '$1 $2 $3')
    : '—';

  return (
    <>
      {accountData?.accountNumber ? (
        /* ── Active Dedicated Virtual Bank Account Card ── */
        <div
          className={`relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#003d24] via-[#005f38] to-[#008751] text-white shadow-md border border-emerald-800/40 ${
            compact ? 'p-4 sm:p-5' : 'p-5 sm:p-6'
          }`}
        >
          {/* Subtle Watermark Decoration */}
          <div className="absolute -right-8 -bottom-10 opacity-10 pointer-events-none">
            <Landmark className="w-48 h-48 text-white" />
          </div>

          <div className="relative z-10 flex flex-col gap-4">
            {/* Top Row: Bank Info & Live Auto-Credit Badge */}
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-xl bg-white/15 backdrop-blur-xs border border-white/20 text-white shadow-inner">
                  <Landmark className="h-5 w-5 text-emerald-200" />
                </div>
                <div>
                  <div className="text-[10px] sm:text-xs font-semibold text-emerald-200/90 uppercase tracking-wider">
                    Dedicated Virtual Account
                  </div>
                  <div className="text-sm sm:text-base font-black tracking-tight text-white uppercase">
                    {accountData.bankName || 'Wema Bank'}
                  </div>
                </div>
              </div>

              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold bg-emerald-400/20 text-emerald-200 border border-emerald-400/30 backdrop-blur-xs">
                <Zap className="h-3.5 w-3.5 text-amber-300 fill-amber-300" />
                Instant Auto-Credit 24/7
              </span>
            </div>

            {/* Middle Row: Account Number with 1-Click Copy */}
            <div className="bg-black/25 backdrop-blur-sm rounded-xl p-3 sm:p-4 border border-white/10 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[10px] sm:text-[11px] font-medium text-emerald-100/70 uppercase tracking-wider mb-0.5">
                  Account Number
                </div>
                <div className="text-xl sm:text-2xl md:text-3xl font-mono font-black tracking-wider text-white select-all">
                  {formattedAcctNum}
                </div>
              </div>

              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white/20 hover:bg-white/30 text-white font-bold text-xs transition-colors shrink-0 cursor-pointer shadow-xs active:scale-95"
                title="Copy Account Number"
              >
                {copied ? (
                  <>
                    <Check className="h-4 w-4 text-emerald-300" />
                    <span className="text-emerald-200">Copied!</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4" />
                    <span>Copy</span>
                  </>
                )}
              </button>
            </div>

            {/* Bottom Row: Account Name & Instruction */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1 border-t border-white/10 text-xs">
              <div className="min-w-0">
                <span className="text-emerald-200/80 font-medium">Account Name: </span>
                <span className="font-bold text-white uppercase truncate">
                  {accountData.accountName}
                </span>
              </div>
              <div className="flex items-center gap-1 text-[11px] text-emerald-100/80">
                <Info className="h-3.5 w-3.5 shrink-0 text-emerald-300" />
                <span>Transfer from any Nigerian banking app or USSD</span>
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* ── Activate Dedicated Account Callout Banner ── */
        <div
          className={`relative overflow-hidden rounded-2xl border-2 border-emerald-600/30 bg-gradient-to-r from-emerald-50 via-teal-50 to-white shadow-xs ${
            compact ? 'p-4 sm:p-5' : 'p-5 sm:p-6'
          }`}
        >
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5 min-w-0">
              <div className="flex h-11 w-11 sm:h-12 sm:w-12 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#008751] to-[#005f38] text-white shadow-sm mt-0.5">
                <Landmark className="h-6 w-6 text-emerald-100" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-base sm:text-lg font-black text-gray-900 tracking-tight">
                    Get Your Dedicated Virtual Account
                  </h3>
                  <Badge variant="outline" className="text-[10px] font-bold text-emerald-700 bg-emerald-100/60 border-emerald-300 gap-1">
                    <Sparkles className="h-3 w-3 text-emerald-600" /> Instant Bank Transfer
                  </Badge>
                </div>
                <p className="text-xs sm:text-sm text-gray-600 mt-1 leading-relaxed max-w-xl">
                  Activate a permanent virtual bank account number dedicated to your wallet.
                  Transfer money from any Nigerian bank app or USSD for instant 24/7 auto-credit with zero delays.
                </p>
              </div>
            </div>

            <div className="shrink-0 flex items-center gap-3">
              <Button
                type="button"
                onClick={() => setIsModalOpen(true)}
                disabled={isLoading}
                className="h-11 px-5 font-bold bg-[#008751] hover:bg-[#006e42] text-white rounded-xl shadow-xs gap-2 text-xs sm:text-sm cursor-pointer whitespace-nowrap"
              >
                <ShieldCheck className="h-4 w-4" />
                <span>{isLoading ? 'Checking...' : 'Activate Dedicated Account'}</span>
                <ArrowRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* ── NIN KYC Verification Modal ── */}
      <NinKycModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSuccess={handleKycSuccess}
      />
    </>
  );
}
