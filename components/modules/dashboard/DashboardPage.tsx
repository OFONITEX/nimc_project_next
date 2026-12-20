'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  Wallet,
  History,
  ShieldCheck,
  Zap,
  IdCard,
  PenTool,
  CreditCard,
  FileText,
  FileSignature,
  GraduationCap,
  FileEdit,
  Unlink,
  UserPlus,
  MessageSquare,
  Bot,
  BookOpen,
  Headphones,
} from 'lucide-react';
import { useAppDispatch, useAppSelector } from '@/redux/hooks';
import { updateWalletBalance } from '@/redux/slices/authSlice';
import { formatMoney } from '@/helpers/format/formatMoney';
import { supabase } from '@/lib/supabase/client';
import { RecentActivityTable } from './RecentActivityTable';
import { DedicatedAccountCard } from './DedicatedAccountCard';

export function DashboardPage() {
  const dispatch = useAppDispatch();
  const currentUser = useAppSelector((state) => state.auth.currentUser);
  const [todayCount, setTodayCount] = React.useState<number | string>('—');
  const [totalCount, setTotalCount] = React.useState<number | string>('—');
  const [liveBalance, setLiveBalance] = React.useState<number>(0);

  const isAdmin =
    currentUser?.email?.toLowerCase().trim() === 'brinoekanem@gmail.com' ||
    currentUser?.role === 'admin';
  const isAgent = currentUser?.role === 'agent';

  // Handle Monnify checkout return on /dashboard
  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const ref = params.get('monnify_ref') || params.get('paymentReference') || params.get('transactionReference');
    const amt = parseFloat(params.get('amount') || '0');
    const em = params.get('email') || currentUser?.email || '';
    if (ref) {
      (async () => {
        try {
          const res = await fetch(`/api/monnify-verify?paymentReference=${encodeURIComponent(ref)}&amount=${amt}&email=${encodeURIComponent(em)}`);
          const data = await res.json().catch(() => ({}));
          if (data?.walletCredited && data.newBalance !== null && data.newBalance !== undefined) {
            setLiveBalance(data.newBalance);
            dispatch(updateWalletBalance(data.newBalance));
          }
        } catch {}
      })();
      window.history.replaceState({}, document.title, window.location.pathname);
    }
  }, [currentUser?.email, dispatch]);

  React.useEffect(() => {
    if (!currentUser?.id) return;
    setLiveBalance(currentUser.wallet_balance || 0);

    async function loadDashboardStats() {
      if (
        !currentUser?.id ||
        currentUser.id === 'dev-local-user-id' ||
        currentUser.id === '00000000-0000-0000-0000-000000000001'
      ) {
        return;
      }

      // 1. Fetch live wallet balance (with same-origin /api/auth/me fallback)
      try {
        let fetchedBal: number | null = null;
        const { data } = await supabase
          .from('users')
          .select('wallet_balance')
          .eq('id', currentUser.id)
          .single();
        if (data?.wallet_balance !== undefined) {
          fetchedBal = parseFloat(data.wallet_balance) || 0;
        } else {
          const { data: { session } } = await supabase.auth.getSession();
          if (session?.access_token) {
            const meRes = await fetch('/api/auth/me', {
              cache: 'no-store',
              headers: { Authorization: `Bearer ${session.access_token}` },
            });
            if (meRes.ok) {
              const meJson = await meRes.json().catch(() => null);
              if (meJson?.success && meJson.user?.wallet_balance !== undefined) {
                fetchedBal = parseFloat(meJson.user.wallet_balance) || 0;
              }
            }
          }
        }
        if (fetchedBal !== null) {
          setLiveBalance(fetchedBal);
          dispatch(updateWalletBalance(fetchedBal));
        }
      } catch (err) {
        console.warn('Live balance load warning:', err);
      }

      // 2. Fetch Today's 24h count
      try {
        const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
        let todayQuery = supabase
          .from('verification_history')
          .select('id', { count: 'exact', head: true })
          .gte('created_at', since);
        if (!isAdmin) {
          todayQuery = todayQuery.eq('user_id', currentUser.id);
        }
        const { count } = await todayQuery;
        setTodayCount(count !== null && count !== undefined ? count : 0);
      } catch {
        setTodayCount(0);
      }

      // 3. Fetch Total all-time count
      try {
        let totalQuery = supabase
          .from('verification_history')
          .select('id', { count: 'exact', head: true });
        if (!isAdmin) {
          totalQuery = totalQuery.eq('user_id', currentUser.id);
        }
        const { count } = await totalQuery;
        setTotalCount(
          count !== null && count !== undefined
            ? count.toLocaleString()
            : '0'
        );
      } catch {
        setTotalCount(0);
      }
    }

    loadDashboardStats();
  }, [currentUser?.id, currentUser?.wallet_balance, isAdmin]);

  if (!currentUser) return null;

  const displayName =
    currentUser.firstname || currentUser.full_name || currentUser.email;

  const verifyFee = isAdmin ? '₦100' : isAgent ? '₦150' : '₦200';
  const valFee = isAdmin ? '₦750' : isAgent ? '₦1,000' : '₦1,500';
  const ipeFee = isAdmin ? '₦350' : isAgent ? '₦600' : '₦1,500';
  const modIpeFee = isAdmin ? '₦1,500' : isAgent ? '₦2,000' : '₦3,000';
  const perFee = isAdmin ? '₦150' : isAgent ? '₦300' : '₦1,000';

  const services = [
    {
      href: '/verify',
      icon: <IdCard className="h-5 w-5" />,
      bg: 'bg-[#e8f5e9]',
      color: 'text-[#2e7d32]',
      name: 'NIN Verification',
      desc: 'Verify NIN records',
      price: verifyFee,
    },
    {
      href: '/validation',
      icon: <ShieldCheck className="h-5 w-5" />,
      bg: 'bg-[#e0f2f1]',
      color: 'text-[#00695c]',
      name: 'NIN Validation',
      desc: 'Resolve NIN issues',
      price: valFee,
    },
    {
      href: '/personalization',
      icon: <PenTool className="h-5 w-5" />,
      bg: 'bg-[#f1f8e9]',
      color: 'text-[#558b2f]',
      name: 'Personalization',
      desc: 'Update NIN details',
      price: perFee,
    },
    {
      href: '/bvn',
      icon: <CreditCard className="h-5 w-5" />,
      bg: 'bg-[#e3f2fd]',
      color: 'text-[#1565c0]',
      name: 'BVN Verification',
      desc: 'Verify BVN records',
      price: verifyFee,
    },
    {
      href: '/ipe',
      icon: <FileText className="h-5 w-5" />,
      bg: 'bg-[#fff3e0]',
      color: 'text-[#e65100]',
      name: 'IPE Services',
      desc: 'Identity management',
      price: ipeFee,
    },
    {
      href: '/modification-ipe',
      icon: <FileSignature className="h-5 w-5" />,
      bg: 'bg-[#fef3c7]',
      color: 'text-[#d97706]',
      name: 'Modification IPE',
      desc: '15-char modification tracking',
      price: modIpeFee,
    },
    {
      href: '/jamb',
      icon: <GraduationCap className="h-5 w-5" />,
      bg: 'bg-[#ede7f6]',
      color: 'text-[#4527a0]',
      name: 'JAMB Services',
      desc: 'Result slip, Admission letter & CAPS',
      price: 'From ₦500',
    },
    {
      href: '/correction',
      icon: <FileEdit className="h-5 w-5" />,
      bg: 'bg-[#fce4ec]',
      color: 'text-[#880e4f]',
      name: 'Data Correction',
      desc: 'Fix incorrect records',
      price: 'From ₦7,500',
    },
    {
      href: '/enrollment',
      icon: <UserPlus className="h-5 w-5" />,
      bg: 'bg-[#e0f2fe]',
      color: 'text-[#0369a1]',
      name: 'NIN Enrollment',
      desc: 'Child & Adult appearance enrollment',
      price: 'From ₦20,000',
    },
    {
      href: '/bulk-sms',
      icon: <MessageSquare className="h-5 w-5" />,
      bg: 'bg-[#dcfce7]',
      color: 'text-[#15803d]',
      name: 'Bulk SMS',
      desc: 'Send SMS to multiple contacts',
      price: '₦10 / page',
    },
    {
      href: '/delink',
      icon: <Unlink className="h-5 w-5" />,
      bg: 'bg-[#ecfdf5]',
      color: 'text-[#008751]',
      name: 'Self Service Delink',
      desc: 'NIN self-service delink',
      price: '₦6,000',
    },
    {
      href: '/ai',
      icon: <Bot className="h-5 w-5" />,
      bg: 'bg-[#e8eaf6]',
      color: 'text-[#283593]',
      name: 'AI Assistant',
      desc: 'Get identity help',
      price: 'Free',
    },
  ];

  return (
    <div className="space-y-3.5 sm:space-y-4 max-w-5xl mx-auto min-w-0">
      {/* ── 1. Dedicated Virtual Bank Account Card (Green Header Card) ── */}
      <DedicatedAccountCard />

      {/* ── 2. Stat Cards Grid (2 per row on mobile, 4 on desktop) ── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-3">
        {/* Wallet Card */}
        <div className="flex items-center sm:items-start gap-2 sm:gap-3 rounded-xl border border-black/10 bg-white p-2.5 sm:p-3.5 shadow-2xs transition-all hover:shadow-xs hover:-translate-y-0.5 min-w-0">
          <div className="flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-[#008751] to-[#00b369] text-white shadow-2xs">
            <Wallet className="h-4 w-4" />
          </div>
          <div className="flex flex-col min-w-0 flex-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-gray-500 truncate">
              Wallet
            </span>
            <span className="text-xs sm:text-base font-black text-gray-900 leading-tight mt-0.5 truncate">
              {formatMoney(liveBalance)}
            </span>
            <span className="text-[10px] font-semibold text-[#008751] mt-0.5 truncate">
              <Link href="/fund" className="hover:underline">
                Top up &rarr;
              </Link>
            </span>
          </div>
        </div>

        {/* Today's Lookups Card */}
        <div className="flex items-center sm:items-start gap-2 sm:gap-3 rounded-xl border border-black/10 bg-white p-2.5 sm:p-3.5 shadow-2xs transition-all hover:shadow-xs hover:-translate-y-0.5 min-w-0">
          <div className="flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-[#3b82f6] to-[#2563eb] text-white shadow-2xs">
            <History className="h-4 w-4" />
          </div>
          <div className="flex flex-col min-w-0 flex-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-gray-500 truncate">
              Today (24h)
            </span>
            <span className="text-xs sm:text-base font-black text-gray-900 leading-tight mt-0.5 truncate">
              {todayCount}
            </span>
            <span className="text-[10px] text-gray-400 mt-0.5 truncate">
              Past 24 hours
            </span>
          </div>
        </div>

        {/* Total Verifications Card */}
        <div className="flex items-center sm:items-start gap-2 sm:gap-3 rounded-xl border border-black/10 bg-white p-2.5 sm:p-3.5 shadow-2xs transition-all hover:shadow-xs hover:-translate-y-0.5 min-w-0">
          <div className="flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-[#f59e0b] to-[#f2a900] text-white shadow-2xs">
            <ShieldCheck className="h-4 w-4" />
          </div>
          <div className="flex flex-col min-w-0 flex-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-gray-500 truncate">
              Total Lookups
            </span>
            <span className="text-xs sm:text-base font-black text-gray-900 leading-tight mt-0.5 truncate">
              {totalCount}
            </span>
            <span className="text-[10px] text-gray-400 mt-0.5 truncate">
              {isAdmin ? 'All-time portal' : 'All-time checks'}
            </span>
          </div>
        </div>

        {/* Quick Verify Card */}
        <div className="flex items-center sm:items-start gap-2 sm:gap-3 rounded-xl border border-black/10 bg-white p-2.5 sm:p-3.5 shadow-2xs transition-all hover:shadow-xs hover:-translate-y-0.5 min-w-0">
          <div className="flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-[#8b5cf6] to-[#7c3aed] text-white shadow-2xs">
            <Zap className="h-4 w-4" />
          </div>
          <div className="flex flex-col min-w-0 flex-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-gray-500 truncate">
              Quick Verify
            </span>
            <span className="text-xs sm:text-base font-black text-gray-900 leading-tight mt-0.5 truncate">
              NIN Lookup
            </span>
            <span className="text-[10px] font-semibold text-[#008751] mt-0.5 truncate">
              <Link href="/verify" className="hover:underline">
                Start now &rarr;
              </Link>
            </span>
          </div>
        </div>
      </div>

      {/* ── 3. SERVICES Section ── */}
      <div>
        <div className="mb-2 text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-gray-400 px-0.5">
          Services
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2 sm:gap-2.5 items-stretch">
          {services.map((s) => (
            <Link
              key={s.name}
              href={s.href}
              className="group rounded-xl border border-black/10 bg-white p-2.5 sm:p-3.5 shadow-2xs transition-all hover:-translate-y-0.5 hover:shadow-xs hover:border-[#008751]/40 flex flex-col gap-1 sm:gap-1.5"
            >
              <div
                className={`flex h-8 w-8 items-center justify-center rounded-lg ${s.bg} ${s.color} mb-0.5`}
              >
                {s.icon}
              </div>
              <div className="font-bold text-xs sm:text-sm text-gray-900 leading-snug group-hover:text-[#008751] transition-colors">
                {s.name}
              </div>
              <div className="text-[10px] sm:text-[11px] text-gray-500 leading-snug line-clamp-1">
                {s.desc}
              </div>
              {s.price ? (
                <div className="text-[11px] sm:text-xs font-black text-[#008751] mt-auto pt-1">
                  {s.price}
                </div>
              ) : null}
            </Link>
          ))}
        </div>
      </div>

      {/* ── 4. 24-Hour Verification History Widget ── */}
      <RecentActivityTable userId={currentUser.id} />

      {/* ── 5. RESOURCES Section ── */}
      <div>
        <div className="mb-2 text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-gray-400 px-0.5">
          Resources
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 sm:gap-2.5">
          <Link
            href="/blog"
            className="flex items-center gap-2.5 sm:gap-3 rounded-xl border border-black/10 bg-white p-2.5 sm:p-3.5 shadow-2xs transition-all hover:-translate-y-0.5 hover:shadow-xs"
          >
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#212121] text-white">
              <BookOpen className="h-4 w-4" />
            </div>
            <div className="flex flex-col min-w-0">
              <span className="font-bold text-xs text-gray-900 truncate">NIN Blog</span>
              <span className="text-[10px] sm:text-[11px] text-gray-500 truncate">Guides &amp; articles on Medium</span>
            </div>
          </Link>

          <Link
            href="/contact"
            className="flex items-center gap-2.5 sm:gap-3 rounded-xl border border-black/10 bg-white p-2.5 sm:p-3.5 shadow-2xs transition-all hover:-translate-y-0.5 hover:shadow-xs"
          >
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#e8f5e9] text-[#2e7d32]">
              <Headphones className="h-4 w-4" />
            </div>
            <div className="flex flex-col min-w-0">
              <span className="font-bold text-xs text-gray-900 truncate">Contact &amp; Support</span>
              <span className="text-[10px] sm:text-[11px] text-gray-500 truncate">WhatsApp, email, social</span>
            </div>
          </Link>

          <Link
            href="/fund"
            className="flex items-center gap-2.5 sm:gap-3 rounded-xl border border-black/10 bg-white p-2.5 sm:p-3.5 shadow-2xs transition-all hover:-translate-y-0.5 hover:shadow-xs"
          >
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#e6f5ed] text-[#008751]">
              <Wallet className="h-4 w-4" />
            </div>
            <div className="flex flex-col min-w-0">
              <span className="font-bold text-xs text-gray-900 truncate">Fund Wallet</span>
              <span className="text-[10px] sm:text-[11px] text-gray-500 truncate">Add money for services</span>
            </div>
          </Link>
        </div>
      </div>
    </div>
  );
}
