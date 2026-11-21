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
  Bot,
  BookOpen,
  Headphones,
} from 'lucide-react';
import { useAppSelector } from '@/redux/hooks';
import { formatMoney } from '@/helpers/format/formatMoney';
import { supabase } from '@/lib/supabase/client';
import { RecentActivityTable } from './RecentActivityTable';
import { DedicatedAccountCard } from './DedicatedAccountCard';

export function DashboardPage() {
  const currentUser = useAppSelector((state) => state.auth.currentUser);
  const [todayCount, setTodayCount] = React.useState<number | string>('—');
  const [totalCount, setTotalCount] = React.useState<number | string>('—');
  const [liveBalance, setLiveBalance] = React.useState<number>(0);

  const isAdmin =
    currentUser?.email?.toLowerCase().trim() === 'brinoekanem@gmail.com' ||
    currentUser?.role === 'admin';
  const isAgent = currentUser?.role === 'agent';

  React.useEffect(() => {
    if (!currentUser?.id) return;
    setLiveBalance(currentUser.wallet_balance || 0);

    async function loadDashboardStats() {
      if (!currentUser?.id) return;

      // 1. Fetch live wallet balance
      try {
        const { data } = await supabase
          .from('users')
          .select('wallet_balance')
          .eq('id', currentUser.id)
          .single();
        if (data?.wallet_balance !== undefined) {
          setLiveBalance(parseFloat(data.wallet_balance) || 0);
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
      desc: 'JAMB NIN linkage',
      price: '₦1,000',
    },
    {
      href: '/correction',
      icon: <FileEdit className="h-5 w-5" />,
      bg: 'bg-[#fce4ec]',
      color: 'text-[#880e4f]',
      name: 'Data Correction',
      desc: 'Fix incorrect records',
      price: '₦5,000',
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
    <div className="space-y-5 sm:space-y-6 max-w-5xl mx-auto min-w-0">
      {/* ── 1. Greeting Banner ── */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#004d2e] to-[#008751] p-4 sm:p-7 text-white shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
        <div className="z-10 min-w-0">
          <h2 className="text-lg sm:text-2xl font-extrabold text-white tracking-tight">
            Welcome, {displayName}
          </h2>
          <p className="text-xs sm:text-sm text-white/80 mt-0.5">
            Welcome to your identity management portal
          </p>
        </div>

        <div className="z-10 sm:text-right shrink-0 flex items-center sm:flex-col justify-between sm:justify-start border-t border-white/10 pt-2.5 sm:border-0 sm:pt-0">
          <div className="text-[11px] sm:text-xs font-semibold text-white/70 uppercase tracking-wider">
            Wallet Balance
          </div>
          <div className="text-xl sm:text-3xl font-black text-white tracking-tight leading-tight mt-0.5">
            {formatMoney(liveBalance)}
          </div>
        </div>

        {/* Decorative circle backdrop */}
        <div className="absolute -right-10 -top-14 h-48 w-48 rounded-full bg-white/5 pointer-events-none" />
      </div>

      {/* ── 2. Dedicated Virtual Bank Account Card ── */}
      <DedicatedAccountCard />

      {/* ── 3. Stat Cards Grid (2 per row on mobile, 4 on desktop) ── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
        {/* Wallet Card */}
        <div className="flex items-center sm:items-start gap-2.5 sm:gap-3.5 rounded-xl sm:rounded-2xl border border-black/10 bg-white p-3 sm:p-5 shadow-xs transition-all hover:shadow-sm hover:-translate-y-0.5 min-w-0">
          <div className="flex h-9 w-9 sm:h-12 sm:w-12 shrink-0 items-center justify-center rounded-lg sm:rounded-xl bg-gradient-to-br from-[#008751] to-[#00b369] text-white shadow-2xs">
            <Wallet className="h-4 w-4 sm:h-6 sm:w-6" />
          </div>
          <div className="flex flex-col min-w-0 flex-1">
            <span className="text-[10px] sm:text-xs font-bold uppercase tracking-wider text-gray-500 truncate">
              Wallet
            </span>
            <span className="text-sm sm:text-xl font-black text-gray-900 leading-tight mt-0.5 truncate">
              {formatMoney(liveBalance)}
            </span>
            <span className="text-[10px] sm:text-xs font-semibold text-[#008751] mt-1 sm:mt-1.5 truncate">
              <Link href="/fund" className="hover:underline">
                Top up &rarr;
              </Link>
            </span>
          </div>
        </div>

        {/* Today's Lookups Card */}
        <div className="flex items-center sm:items-start gap-2.5 sm:gap-3.5 rounded-xl sm:rounded-2xl border border-black/10 bg-white p-3 sm:p-5 shadow-xs transition-all hover:shadow-sm hover:-translate-y-0.5 min-w-0">
          <div className="flex h-9 w-9 sm:h-12 sm:w-12 shrink-0 items-center justify-center rounded-lg sm:rounded-xl bg-gradient-to-br from-[#3b82f6] to-[#2563eb] text-white shadow-2xs">
            <History className="h-4 w-4 sm:h-6 sm:w-6" />
          </div>
          <div className="flex flex-col min-w-0 flex-1">
            <span className="text-[10px] sm:text-xs font-bold uppercase tracking-wider text-gray-500 truncate">
              Today (24h)
            </span>
            <span className="text-sm sm:text-xl font-black text-gray-900 leading-tight mt-0.5 truncate">
              {todayCount}
            </span>
            <span className="text-[10px] sm:text-xs text-gray-400 mt-1 sm:mt-1.5 truncate">
              Past 24 hours
            </span>
          </div>
        </div>

        {/* Total Verifications Card */}
        <div className="flex items-center sm:items-start gap-2.5 sm:gap-3.5 rounded-xl sm:rounded-2xl border border-black/10 bg-white p-3 sm:p-5 shadow-xs transition-all hover:shadow-sm hover:-translate-y-0.5 min-w-0">
          <div className="flex h-9 w-9 sm:h-12 sm:w-12 shrink-0 items-center justify-center rounded-lg sm:rounded-xl bg-gradient-to-br from-[#f59e0b] to-[#f2a900] text-white shadow-2xs">
            <ShieldCheck className="h-4 w-4 sm:h-6 sm:w-6" />
          </div>
          <div className="flex flex-col min-w-0 flex-1">
            <span className="text-[10px] sm:text-xs font-bold uppercase tracking-wider text-gray-500 truncate">
              Total Lookups
            </span>
            <span className="text-sm sm:text-xl font-black text-gray-900 leading-tight mt-0.5 truncate">
              {totalCount}
            </span>
            <span className="text-[10px] sm:text-xs text-gray-400 mt-1 sm:mt-1.5 truncate">
              {isAdmin ? 'All-time portal' : 'All-time checks'}
            </span>
          </div>
        </div>

        {/* Quick Verify Card */}
        <div className="flex items-center sm:items-start gap-2.5 sm:gap-3.5 rounded-xl sm:rounded-2xl border border-black/10 bg-white p-3 sm:p-5 shadow-xs transition-all hover:shadow-sm hover:-translate-y-0.5 min-w-0">
          <div className="flex h-9 w-9 sm:h-12 sm:w-12 shrink-0 items-center justify-center rounded-lg sm:rounded-xl bg-gradient-to-br from-[#8b5cf6] to-[#7c3aed] text-white shadow-2xs">
            <Zap className="h-4 w-4 sm:h-6 sm:w-6" />
          </div>
          <div className="flex flex-col min-w-0 flex-1">
            <span className="text-[10px] sm:text-xs font-bold uppercase tracking-wider text-gray-500 truncate">
              Quick Verify
            </span>
            <span className="text-sm sm:text-lg font-black text-gray-900 leading-tight mt-0.5 truncate">
              NIN Lookup
            </span>
            <span className="text-[10px] sm:text-xs font-semibold text-[#008751] mt-1 sm:mt-1.5 truncate">
              <Link href="/verify" className="hover:underline">
                Start now &rarr;
              </Link>
            </span>
          </div>
        </div>
      </div>

      {/* ── 3. SERVICES Section ── */}
      <div>
        <div className="mb-2.5 sm:mb-3 text-[11px] sm:text-xs font-bold uppercase tracking-wider text-gray-400 px-0.5">
          Services
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-4 items-stretch">
          {services.map((s) => (
            <Link
              key={s.name}
              href={s.href}
              className="group rounded-xl sm:rounded-2xl border border-black/10 bg-white p-3 sm:p-5 shadow-xs transition-all hover:-translate-y-0.5 hover:shadow-md hover:border-[#008751]/40 flex flex-col gap-1.5 sm:gap-2"
            >
              <div
                className={`flex h-9 w-9 sm:h-11 sm:w-11 items-center justify-center rounded-lg sm:rounded-xl ${s.bg} ${s.color} mb-0.5`}
              >
                {s.icon}
              </div>
              <div className="font-bold text-xs sm:text-base text-gray-900 leading-snug group-hover:text-[#008751] transition-colors">
                {s.name}
              </div>
              <div className="text-[11px] sm:text-xs text-gray-500 leading-snug line-clamp-1 sm:line-clamp-none">
                {s.desc}
              </div>
              <div className="text-xs sm:text-sm font-black text-[#008751] mt-auto pt-1.5 sm:pt-2">
                {s.price}
              </div>
            </Link>
          ))}
        </div>
      </div>

      {/* ── 4. 24-Hour Verification History Widget ── */}
      <RecentActivityTable userId={currentUser.id} />

      {/* ── 5. RESOURCES Section ── */}
      <div>
        <div className="mb-2.5 sm:mb-3 text-[11px] sm:text-xs font-bold uppercase tracking-wider text-gray-400 px-0.5">
          Resources
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-4">
          <Link
            href="/blog"
            className="flex items-center gap-3 sm:gap-3.5 rounded-xl sm:rounded-2xl border border-black/10 bg-white p-3.5 sm:p-5 shadow-xs transition-all hover:-translate-y-0.5 hover:shadow-sm"
          >
            <div className="flex h-9 w-9 sm:h-11 sm:w-11 shrink-0 items-center justify-center rounded-lg sm:rounded-xl bg-[#212121] text-white">
              <BookOpen className="h-4 w-4 sm:h-5 sm:w-5" />
            </div>
            <div className="flex flex-col min-w-0">
              <span className="font-bold text-xs sm:text-sm text-gray-900 truncate">NIN Blog</span>
              <span className="text-[11px] sm:text-xs text-gray-500 truncate">Guides &amp; articles on Medium</span>
            </div>
          </Link>

          <Link
            href="/contact"
            className="flex items-center gap-3 sm:gap-3.5 rounded-xl sm:rounded-2xl border border-black/10 bg-white p-3.5 sm:p-5 shadow-xs transition-all hover:-translate-y-0.5 hover:shadow-sm"
          >
            <div className="flex h-9 w-9 sm:h-11 sm:w-11 shrink-0 items-center justify-center rounded-lg sm:rounded-xl bg-[#e8f5e9] text-[#2e7d32]">
              <Headphones className="h-4 w-4 sm:h-5 sm:w-5" />
            </div>
            <div className="flex flex-col min-w-0">
              <span className="font-bold text-xs sm:text-sm text-gray-900 truncate">Contact &amp; Support</span>
              <span className="text-[11px] sm:text-xs text-gray-500 truncate">WhatsApp, email, social</span>
            </div>
          </Link>

          <Link
            href="/fund"
            className="flex items-center gap-3 sm:gap-3.5 rounded-xl sm:rounded-2xl border border-black/10 bg-white p-3.5 sm:p-5 shadow-xs transition-all hover:-translate-y-0.5 hover:shadow-sm"
          >
            <div className="flex h-9 w-9 sm:h-11 sm:w-11 shrink-0 items-center justify-center rounded-lg sm:rounded-xl bg-[#e6f5ed] text-[#008751]">
              <Wallet className="h-4 w-4 sm:h-5 sm:w-5" />
            </div>
            <div className="flex flex-col min-w-0">
              <span className="font-bold text-xs sm:text-sm text-gray-900 truncate">Fund Wallet</span>
              <span className="text-[11px] sm:text-xs text-gray-500 truncate">Add money for services</span>
            </div>
          </Link>
        </div>
      </div>
    </div>
  );
}
