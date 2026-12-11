'use client';

import * as React from 'react';
import { Wallet, ShieldCheck, CreditCard, Send, CheckCircle2, AlertCircle, Clock, ArrowRight, Copy, Check } from 'lucide-react';
import { useAppDispatch, useAppSelector } from '@/redux/hooks';
import { updateWalletBalance } from '@/redux/slices/authSlice';
import { Card } from '@/components/ui/atoms/Card';
import { Button } from '@/components/ui/atoms/Button';
import { Badge } from '@/components/ui/atoms/Badge';
import { Input } from '@/components/ui/atoms/Input';
import { ContentWidthContainer } from '@/components/ui/molecules/ContentWidthContainer';
import { formatMoney } from '@/helpers/format/formatMoney';
import { supabase } from '@/lib/supabase/client';
import { DedicatedAccountCard } from '@/components/modules/dashboard/DedicatedAccountCard';
import { MonnifyCheckoutModal, MonnifyTransferAccount } from '@/components/modules/fund/MonnifyCheckoutModal';

interface TransferAccountData {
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
}

export function FundWalletPage() {
  const dispatch = useAppDispatch();
  const [depositAmount, setDepositAmount] = React.useState<number>(0);
  const [customAmount, setCustomAmount] = React.useState<string>('');
  const [isDepositing, setIsDepositing] = React.useState(false);
  const [isGeneratingAccount, setIsGeneratingAccount] = React.useState(false);
  const [transferAccount, setTransferAccount] = React.useState<TransferAccountData | null>(null);
  const [copiedTransfer, setCopiedTransfer] = React.useState(false);
  const [depositMsg, setDepositMsg] = React.useState<{ type: 'success' | 'error' | 'warning'; text: string } | null>(null);
  const [checkoutModalProps, setCheckoutModalProps] = React.useState<{
    isOpen: boolean;
    checkoutUrl?: string | null;
    transferAccount?: MonnifyTransferAccount | null;
    paymentReference: string;
    amount: number;
    customerEmail: string;
  } | null>(null);

  // P2P state
  const [recipientEmail, setRecipientEmail] = React.useState('');
  const [transferAmount, setTransferAmount] = React.useState('');
  const [transferNote, setTransferNote] = React.useState('');
  const [isTransferring, setIsTransferring] = React.useState(false);
  const [transferMsg, setTransferMsg] = React.useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Deposits history
  const [deposits, setDeposits] = React.useState<any[]>([]);

  const currentUser = useAppSelector((state) => state.auth.currentUser);
  const currentBalance = currentUser?.wallet_balance || 0;

  const presets = [200, 500, 1000, 2000, 5000, 10000];

  const loadDeposits = React.useCallback(async () => {
    if (!currentUser?.id) return;
    try {
      const { data } = await supabase
        .from('deposits')
        .select('*')
        .eq('user_id', currentUser.id)
        .order('created_at', { ascending: false })
        .limit(10);
      setDeposits(data || []);
    } catch (e) {
      console.warn('Deposits load error:', e);
    }
  }, [currentUser?.id]);

  React.useEffect(() => {
    loadDeposits();
  }, [loadDeposits]);

  const verifyAndCreditPayment = React.useCallback(async (paymentRef: string, amt: number, userEmail: string) => {
    setIsDepositing(true);
    setDepositMsg({ type: 'warning', text: 'Confirming your payment and crediting your wallet...' });
    try {
      const vUrl = `/api/monnify-verify?paymentReference=${encodeURIComponent(paymentRef)}&email=${encodeURIComponent(userEmail || '')}&amount=${amt || 0}`;
      const vRes = await fetch(vUrl);
      const vData = await vRes.json();
      if (vData.success && (vData.walletCredited || vData.paymentStatus === 'PAID')) {
        const creditedAmount = vData.amountPaid || amt || 0;
        setDepositMsg({
          type: 'success',
          text: `Payment Successful! ₦${Number(creditedAmount).toLocaleString()} has been credited to your wallet. Redirecting...`,
        });
        if (vData.newBalance !== null && vData.newBalance !== undefined) {
          dispatch(updateWalletBalance(vData.newBalance));
        }
        loadDeposits();
        setTimeout(() => {
          window.location.href = '/dashboard';
        }, 1800);
      } else {
        setDepositMsg({
          type: 'warning',
          text: vData.error || 'Payment received. Your wallet balance will update shortly once confirmed by your bank.',
        });
        loadDeposits();
      }
    } catch (err: any) {
      setDepositMsg({
        type: 'warning',
        text: 'Payment received. Please refresh in a moment to see your updated balance.',
      });
    } finally {
      setIsDepositing(false);
    }
  }, [dispatch, loadDeposits]);

  // Handle auto-verification if returning from standalone redirect
  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const ref = params.get('monnify_ref') || params.get('paymentReference') || params.get('transactionReference');
    const amt = parseFloat(params.get('amount') || '0');
    const em = params.get('email') || currentUser?.email || '';
    if (ref) {
      verifyAndCreditPayment(ref, amt, em);
      window.history.replaceState({}, document.title, window.location.pathname);
    }
    const autoPay = params.get('auto') === '1';
    const paramAmt = parseInt(params.get('amount') || '0', 10);
    if (autoPay && paramAmt >= 100) {
      setDepositAmount(paramAmt);
      setCustomAmount(paramAmt.toString());

      // Clean query parameter to prevent repeated auto-triggering on page refresh
      const cleanUrl = new URL(window.location.href);
      cleanUrl.searchParams.delete('auto');
      window.history.replaceState({}, document.title, cleanUrl.toString());

      const timer = setTimeout(async () => {
        const { data: { session: currentSession } } = await supabase.auth.getSession();
        if (currentSession || currentUser?.email || em) {
          handleGenerateTransferAccount(paramAmt);
        }
      }, 600);
      return () => clearTimeout(timer);
    }
  }, [currentUser?.email, verifyAndCreditPayment]);

  const copyTransferAccount = () => {
    if (!transferAccount?.accountNumber) return;
    navigator.clipboard.writeText(transferAccount.accountNumber);
    setCopiedTransfer(true);
    setTimeout(() => setCopiedTransfer(false), 2000);
  };

  const handleGenerateTransferAccount = async (overrideAmount?: number) => {
    const amt = overrideAmount || depositAmount;
    setDepositMsg(null);
    if (!amt || amt < 100) {
      setDepositMsg({ type: 'error', text: 'Minimum funding amount is ₦100.' });
      return;
    }

    setIsGeneratingAccount(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token;
      const initHeaders: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (token) {
        initHeaders['Authorization'] = `Bearer ${token}`;
      }

      const urlEmail = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('email') || '' : '';
      const activeEmail = (currentUser?.email || session?.user?.email || urlEmail || '').trim();
      const activeName = (currentUser?.full_name || session?.user?.user_metadata?.full_name || 'Customer').trim();

      if (!activeEmail) {
        setIsGeneratingAccount(false);
        setDepositMsg({
          type: 'error',
          text: 'Please log in to your account before proceeding with wallet funding.',
        });
        return;
      }

      const res = await fetch('/api/monnify-transfer-account', {
        method: 'POST',
        headers: initHeaders,
        body: JSON.stringify({
          amount: amt,
          customerEmail: activeEmail,
          customerName: activeName,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to generate transfer account.');
      }

      setTransferAccount(data);
      setDepositMsg({
        type: 'success',
        text: `Bank transfer account generated! Transfer exactly ₦${Number(data.amount).toLocaleString()} to the Moniepoint account below.`,
      });

      // Background listener for incoming credit
      let checkInterval: any = null;
      let isChecking = false;
      checkInterval = setInterval(async () => {
        if (isChecking) return;
        isChecking = true;
        try {
          const checkUrl = `/api/monnify-verify?paymentReference=${encodeURIComponent(data.paymentReference)}&email=${encodeURIComponent(activeEmail)}&amount=${data.amount}`;
          const checkRes = await fetch(checkUrl, { signal: AbortSignal.timeout(4000) });
          const checkData = await checkRes.json();
          if (checkData.success && (checkData.walletCredited || checkData.paymentStatus === 'PAID')) {
            clearInterval(checkInterval);
            await verifyAndCreditPayment(data.paymentReference, data.amount, activeEmail);
          }
        } catch {}
        finally {
          isChecking = false;
        }
      }, 5000);
    } catch (err: any) {
      setDepositMsg({ type: 'error', text: err.message || 'Could not generate transfer account.' });
    } finally {
      setIsGeneratingAccount(false);
    }
  };

  const handlePresetClick = (amount: number) => {
    setDepositAmount(amount);
    setCustomAmount(amount.toString());
  };

  const handleCustomChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value.replace(/\D/g, '');
    setCustomAmount(val);
    const parsed = parseInt(val, 10);
    if (!isNaN(parsed)) setDepositAmount(parsed);
  };

  const handleMonnifyDeposit = async () => {
    setDepositMsg(null);
    if (!depositAmount || depositAmount < 100) {
      setDepositMsg({ type: 'error', text: 'Minimum funding amount is ₦100.' });
      return;
    }

    setIsDepositing(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token;
      const initHeaders: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (token) {
        initHeaders['Authorization'] = `Bearer ${token}`;
      }

      const urlEmail = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('email') || '' : '';
      const activeEmail = (currentUser?.email || session?.user?.email || urlEmail || '').trim();
      const activeName = (currentUser?.full_name || session?.user?.user_metadata?.full_name || 'Customer').trim();

      if (!activeEmail) {
        setIsDepositing(false);
        setDepositMsg({
          type: 'error',
          text: 'Please log in to your account before proceeding with wallet funding.',
        });
        return;
      }

      const initRes = await fetch('/api/monnify-initialize', {
        method: 'POST',
        headers: initHeaders,
        body: JSON.stringify({
          amount: depositAmount,
          customerEmail: activeEmail,
          customerName: activeName,
          redirectPath: '/fund',
          mode: 'sdk',
        }),
      });

      const initData = await initRes.json();
      if (!initRes.ok || !initData.success) {
        setIsDepositing(false);
        const rawErr = initData.error || 'Failed to initialize payment gateway. Please try again.';
        const friendlyText = (rawErr.toLowerCase().includes('error processing the request') || rawErr.toLowerCase().includes('momentary') || rawErr.toLowerCase().includes('bank switch') || rawErr.toLowerCase().includes('try again later'))
          ? 'Payment Gateway had a momentary bank switch delay. Please tap "Pay with Monnify" again to proceed.'
          : rawErr;
        setDepositMsg({
          type: 'error',
          text: friendlyText,
        });
        return;
      }

      const txRef = initData.transactionReference || initData.paymentReference;
      setIsDepositing(false);

      // Launch full Monnify Checkout Window directly over the screen (Image 3)
      setCheckoutModalProps({
        isOpen: true,
        checkoutUrl: initData.checkoutUrl,
        transferAccount: initData.transferAccount,
        paymentReference: txRef,
        amount: depositAmount,
        customerEmail: activeEmail,
      });
    } catch (err: any) {
      setIsDepositing(false);
      setDepositMsg({ type: 'error', text: err.message || 'Payment initiation failed.' });
    }
  };

  const handleP2pTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    setTransferMsg(null);

    const email = recipientEmail.trim().toLowerCase();
    const amt = parseFloat(transferAmount);

    if (!email) {
      setTransferMsg({ type: 'error', text: "Please enter the recipient's registered email address." });
      return;
    }
    if (!amt || amt < 100) {
      setTransferMsg({ type: 'error', text: 'Minimum transfer amount is ₦100.' });
      return;
    }
    if (currentUser?.email && email === currentUser.email.toLowerCase()) {
      setTransferMsg({ type: 'error', text: 'You cannot transfer funds to your own account.' });
      return;
    }
    if (amt > currentBalance) {
      setTransferMsg({
        type: 'error',
        text: `Insufficient funds. Your wallet balance is ${formatMoney(currentBalance)}.`,
      });
      return;
    }

    setIsTransferring(true);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const token = session?.access_token;

      const resp = await fetch('/api/transfer-wallet', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          senderEmail: currentUser?.email,
          recipientEmail: email,
          amount: amt,
          note: transferNote || '',
        }),
      });

      const resData = await resp.json();
      if (!resp.ok || !resData.success) {
        throw new Error(resData.error || 'Transfer failed.');
      }

      if (resData.sender_new_balance !== undefined) {
        dispatch(updateWalletBalance(resData.sender_new_balance));
      }

      setTransferMsg({
        type: 'success',
        text: `Transfer Successful! ${formatMoney(amt)} sent to ${resData.recipient_name || email}.`,
      });
      setRecipientEmail('');
      setTransferAmount('');
      setTransferNote('');
    } catch (err: any) {
      setTransferMsg({ type: 'error', text: err.message || 'Transfer failed.' });
    } finally {
      setIsTransferring(false);
    }
  };

  return (
    <ContentWidthContainer variant="wide" className="space-y-6">
      {/* ── Page Header ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
        <div className="flex items-center gap-3 sm:gap-4">
          <div className="flex h-11 w-11 sm:h-13 sm:w-13 items-center justify-center rounded-xl sm:rounded-2xl bg-gradient-to-br from-[#0066cc] to-[#003366] text-white shadow-sm shrink-0">
            <Wallet className="h-6 w-6 sm:h-7 sm:w-7" />
          </div>
          <div>
            <h2 className="text-xl sm:text-2xl font-black tracking-tight text-foreground">
              Fund Your Wallet
            </h2>
            <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
              Instant deposits via Monnify Payment Gateway
            </p>
          </div>
        </div>

        {/* Current Balance Pill */}
        <div className="flex items-center justify-between sm:justify-start gap-3 rounded-xl sm:rounded-2xl border border-border bg-card px-4 py-2.5 shadow-xs">
          <span className="text-xs font-semibold text-muted-foreground">Current Balance:</span>
          <span className="text-base sm:text-lg font-black text-[#0066cc]">
            {formatMoney(currentBalance)}
          </span>
        </div>
      </div>

      {/* ── Method 1: Dedicated Virtual Bank Account (Direct Transfer) ── */}
      <DedicatedAccountCard />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
        {/* ── 1. Monnify Deposit Card ── */}
        <Card className="p-4 sm:p-6 rounded-2xl border border-border shadow-xs space-y-4 sm:space-y-5">
          <div className="flex items-center gap-2 text-foreground font-bold text-base border-b border-border pb-3">
            <CreditCard className="h-5 w-5 text-[#0066cc]" />
            <span>Automated Online Deposit</span>
          </div>

          <div>
            <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground block mb-2">
              Select Preset Amount
            </label>
            <div className="grid grid-cols-3 gap-2">
              {presets.map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => handlePresetClick(amt)}
                  className={`py-2 px-2.5 rounded-xl border text-xs font-bold transition-all ${
                    depositAmount === amt
                      ? 'bg-[#0066cc] text-white border-[#0066cc] shadow-xs'
                      : 'bg-card text-foreground border-border hover:bg-muted'
                  }`}
                >
                  ₦{amt.toLocaleString()}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground block mb-2">
              Or Enter Custom Amount (₦)
            </label>
            <div className="relative flex items-center">
              <span className="absolute left-3.5 text-sm font-bold text-muted-foreground">₦</span>
              <Input
                value={customAmount}
                onChange={handleCustomChange}
                placeholder=""
                className="pl-8 h-11 font-bold text-base"
              />
            </div>
          </div>

          {depositMsg && (
            <div
              className={`p-3 rounded-xl border text-xs font-semibold flex items-center gap-2 ${
                depositMsg.type === 'success'
                  ? 'bg-green-50 border-green-200 text-green-700'
                  : depositMsg.type === 'error'
                  ? 'bg-red-50 border-red-200 text-red-600'
                  : 'bg-amber-50 border-amber-200 text-amber-700'
              }`}
            >
              {depositMsg.type === 'success' ? (
                <CheckCircle2 className="h-4 w-4 shrink-0" />
              ) : (
                <AlertCircle className="h-4 w-4 shrink-0" />
              )}
              <span>{depositMsg.text}</span>
            </div>
          )}

          {/* ── Generated Bank Transfer Account Card ── */}
          {transferAccount ? (
            <div className="rounded-2xl border-2 border-emerald-500/30 bg-emerald-50/60 p-4 sm:p-5 space-y-3.5 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-black text-emerald-950 uppercase tracking-wider flex items-center gap-1.5">
                  <span className="inline-block w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                  Direct Deposit Account
                </span>
                <span className="text-[11px] font-bold text-emerald-800 bg-emerald-100/90 border border-emerald-300 px-2.5 py-0.5 rounded-full">
                  Valid for 40 mins
                </span>
              </div>

              <div className="bg-white rounded-xl p-3.5 border border-emerald-200/80 shadow-xs space-y-2.5">
                <div className="flex justify-between items-center text-xs">
                  <span className="text-muted-foreground font-semibold">Bank Name:</span>
                  <span className="font-black text-foreground uppercase tracking-wide">{transferAccount.bankName}</span>
                </div>
                <div className="flex justify-between items-center text-xs">
                  <span className="text-muted-foreground font-semibold">Account Name:</span>
                  <span className="font-bold text-foreground truncate max-w-[200px]">{transferAccount.accountName}</span>
                </div>
                <div className="flex justify-between items-center pt-2 border-t border-border/60">
                  <span className="text-xs text-muted-foreground font-semibold">Account Number:</span>
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-black text-lg text-emerald-700 tracking-wider">
                      {transferAccount.accountNumber}
                    </span>
                    <button
                      type="button"
                      onClick={copyTransferAccount}
                      className="px-2.5 py-1 text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg transition-all shadow-xs flex items-center gap-1 active:scale-95 cursor-pointer"
                    >
                      {copiedTransfer ? (
                        <>
                          <Check className="h-3 w-3" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
                <div className="flex justify-between items-center text-xs pt-2 border-t border-border/60">
                  <span className="text-muted-foreground font-semibold">Exact Amount to Pay:</span>
                  <span className="font-black text-foreground text-sm">₦{Number(transferAccount.amount).toLocaleString()}</span>
                </div>
              </div>

              <div className="flex items-center gap-2 text-xs text-emerald-800 font-medium">
                <Clock className="w-4 h-4 shrink-0 text-emerald-600 animate-pulse" />
                <span>Make a transfer from your bank app. Your wallet will credit automatically once received.</span>
              </div>

              <div className="flex flex-col sm:flex-row gap-2 pt-1">
                <Button
                  type="button"
                  onClick={() => verifyAndCreditPayment(transferAccount.paymentReference, transferAccount.amount, transferAccount.customerEmail)}
                  isLoading={isDepositing}
                  className="flex-1 h-10 font-bold text-xs bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs"
                >
                  I Have Sent the Money
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setTransferAccount(null)}
                  className="h-10 text-xs font-bold"
                >
                  Cancel
                </Button>
              </div>
            </div>
          ) : (
            <div className="space-y-2.5">
              <Button
                type="button"
                onClick={handleMonnifyDeposit}
                isLoading={isDepositing}
                className="w-full h-11 font-bold text-sm bg-[#0066cc] hover:bg-[#004c99] text-white shadow-xs flex items-center justify-center gap-2"
              >
                <CreditCard className="h-4 w-4" />
                <span>Pay with Monnify (Transfer &amp; Card)</span>
              </Button>

              <Button
                type="button"
                variant="outline"
                onClick={() => handleGenerateTransferAccount()}
                isLoading={isGeneratingAccount}
                className="w-full h-10 font-bold text-xs text-emerald-700 hover:text-emerald-800 border-emerald-300 hover:bg-emerald-50 flex items-center justify-center gap-1.5"
              >
                <Wallet className="h-3.5 w-3.5" />
                <span>Or Display Account Number Directly on Page</span>
              </Button>
            </div>
          )}

          {/* Security Badges */}
          <div className="grid grid-cols-2 gap-3 pt-2 border-t border-border text-center">
            <div className="flex flex-col items-center">
              <ShieldCheck className="h-4 w-4 text-emerald-600 mb-0.5" />
              <span className="text-[11px] font-bold text-foreground">Bank Grade Security</span>
              <span className="text-[10px] text-muted-foreground">256-bit SSL encrypted</span>
            </div>
            <div className="flex flex-col items-center">
              <CreditCard className="h-4 w-4 text-sky-600 mb-0.5" />
              <span className="text-[11px] font-bold text-foreground">Instant Credit</span>
              <span className="text-[10px] text-muted-foreground">Automated wallet update</span>
            </div>
          </div>
        </Card>

        {/* ── 2. P2P Instant Transfer Card ── */}
        <Card className="p-5 sm:p-6 rounded-2xl border border-border shadow-xs space-y-4">
          <div className="rounded-xl bg-gradient-to-br from-[#ecfdf5] to-[#d1fae5] border border-[#a7f3d0] p-3.5 flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#10b981] text-white font-bold">
              <Send className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <strong className="text-emerald-900 text-sm">Transfer Funds to Another Account</strong>
                <Badge className="bg-[#10b981] text-white text-[9px] font-extrabold uppercase">P2P Instant</Badge>
              </div>
              <p className="text-emerald-700 text-xs mt-0.5">Send wallet balance instantly to any registered user on myninverify.com</p>
            </div>
          </div>

          <form onSubmit={handleP2pTransfer} className="space-y-3.5">
            <div>
              <label className="text-xs font-semibold text-foreground block mb-1.5">
                Recipient Registered Email
              </label>
              <Input
                type="email"
                value={recipientEmail}
                onChange={(e) => setRecipientEmail(e.target.value)}
                placeholder="e.g. colleague@example.com"
                disabled={isTransferring}
                className="h-10 text-sm"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-foreground block mb-1.5">
                Transfer Amount (₦)
              </label>
              <Input
                type="number"
                value={transferAmount}
                onChange={(e) => setTransferAmount(e.target.value)}
                placeholder="e.g. 1000"
                min={100}
                disabled={isTransferring}
                className="h-10 text-sm font-semibold"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-foreground block mb-1.5">
                Transfer Note (Optional)
              </label>
              <Input
                value={transferNote}
                onChange={(e) => setTransferNote(e.target.value)}
                placeholder="e.g. For NIN validation services"
                disabled={isTransferring}
                className="h-10 text-sm"
              />
            </div>

            {transferMsg && (
              <div
                className={`p-3 rounded-xl border text-xs font-semibold flex items-center gap-2 ${
                  transferMsg.type === 'success'
                    ? 'bg-green-50 border-green-200 text-green-700'
                    : 'bg-red-50 border-red-200 text-red-600'
                }`}
              >
                {transferMsg.type === 'success' ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                ) : (
                  <AlertCircle className="h-4 w-4 shrink-0" />
                )}
                <span>{transferMsg.text}</span>
              </div>
            )}

            <Button
              type="submit"
              variant="default"
              isLoading={isTransferring}
              className="w-full h-10 font-bold text-sm bg-emerald-700 hover:bg-emerald-800 text-white"
            >
              Transfer Funds Instantly
            </Button>
          </form>
        </Card>
      </div>

      {/* ── 3. Recent Deposits Table ── */}
      <div className="rounded-2xl border border-border bg-card shadow-xs overflow-hidden mt-6">
        <div className="p-4 sm:p-5 border-b border-border flex items-center justify-between">
          <h3 className="text-base font-bold text-foreground flex items-center gap-2">
            <Clock className="h-4 w-4 text-[#0066cc]" /> Recent Wallet Deposits
          </h3>
        </div>

        <div className="overflow-x-auto -webkit-overflow-scrolling-touch">
          {deposits.length === 0 ? (
            <div className="p-8 text-center text-xs text-muted-foreground italic">
              No recent deposit transactions found.
            </div>
          ) : (
            <table className="w-full min-w-[500px] text-left text-xs">
              <thead className="bg-muted/50 text-muted-foreground font-bold border-b border-border uppercase tracking-wider text-[10px]">
                <tr>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Reference</th>
                  <th className="px-4 py-3">Amount</th>
                  <th className="px-4 py-3">Source</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {deposits.map((d) => (
                  <tr key={d.id} className="hover:bg-muted/30 transition-colors">
                    <td className="px-4 py-3 whitespace-nowrap text-muted-foreground">
                      {new Date(d.created_at).toLocaleDateString()}
                    </td>
                    <td className="px-4 py-3 font-mono font-bold text-foreground">
                      {d.payment_ref}
                    </td>
                    <td className="px-4 py-3 font-bold text-[#008751]">
                      {formatMoney(d.amount)}
                    </td>
                    <td className="px-4 py-3 capitalize text-foreground">
                      {d.source || 'Monnify'}
                    </td>
                    <td className="px-4 py-3">
                      <span className="inline-flex items-center rounded-md bg-green-50 px-2 py-0.5 text-[10px] font-bold text-green-700 border border-green-200 uppercase">
                        {d.status || 'PAID'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Monnify Live Checkout Modal Overlay (Image 3) */}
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
            loadDeposits();
            setDepositMsg({
              type: 'success',
              text: `Payment Successful! ₦${Number(amountPaid).toLocaleString()} has been credited to your wallet.`,
            });
          }}
        />
      )}
    </ContentWidthContainer>
  );
}

