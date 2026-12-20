'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Home,
  IdCard,
  History,
  ShieldCheck,
  PenTool,
  CreditCard,
  FileText,
  FileSignature,
  GraduationCap,
  FileEdit,
  Unlink,
  UserPlus,
  MessageSquare,
  BookOpen,
  Headphones,
  Wallet,
  KeyRound,
  Crown,
  X,
  MessageCircle,
  Share2,
  Smartphone,
  Download,
  CodeXml,
} from 'lucide-react';
import { useAppSelector, useAppDispatch } from '@/redux/hooks';
import { setSidebarOpen } from '@/redux/slices/uiSlice';
import { formatMoney } from '@/helpers/format/formatMoney';
import { cn } from '@/lib/utils';

export function Sidebar() {
  const pathname = usePathname();
  const cleanPath = (pathname?.replace(/\/+$/, '') || '') || '/';
  const dispatch = useAppDispatch();
  const isSidebarOpen = useAppSelector((state) => state.ui.isSidebarOpen);
  const currentUser = useAppSelector((state) => state.auth.currentUser);

  const [isNativeApp, setIsNativeApp] = React.useState(false);
  const [isDotActive, setIsDotActive] = React.useState(true);

  React.useEffect(() => {
    if (typeof window !== 'undefined' && (window as any).AndroidApp) {
      setIsNativeApp(true);
      if ((window as any).AndroidApp.isFloatingDotActive) {
        try {
          setIsDotActive((window as any).AndroidApp.isFloatingDotActive());
        } catch {}
      }
    }
  }, []);

  const toggleStickyDot = () => {
    if (typeof window === 'undefined') return;
    const next = !isDotActive;
    setIsDotActive(next);
    if (next) {
      (window as any).AndroidApp?.enableFloatingDot?.();
    } else {
      (window as any).AndroidApp?.disableFloatingDot?.();
    }
  };

  const closeSidebar = () => dispatch(setSidebarOpen(false));

  const isAdmin =
    currentUser?.email?.toLowerCase().trim() === 'brinoekanem@gmail.com' || currentUser?.role === 'admin';

  const isIniEssien =
    currentUser?.email?.toLowerCase().trim() === 'iniessien112233@gmail.com';

  const mainLinks = [
    { href: '/dashboard', label: 'Dashboard', icon: <Home className="h-4 w-4 shrink-0" />, route: '/dashboard' },
    { href: '/verify', label: 'NIN Verification', icon: <IdCard className="h-4 w-4 shrink-0" />, route: '/verify' },
    ...(isAdmin ? [{ href: '/logs', label: 'All-Time History', icon: <History className="h-4 w-4 shrink-0" />, route: '/logs' }] : []),
    { href: '/validation', label: 'NIN Validation', icon: <ShieldCheck className="h-4 w-4 shrink-0" />, route: '/validation' },
    { href: '/personalization', label: 'Personalization', icon: <PenTool className="h-4 w-4 shrink-0" />, route: '/personalization' },
    { href: '/bvn', label: 'BVN Verification', icon: <CreditCard className="h-4 w-4 shrink-0" />, route: '/bvn' },
    { href: '/ipe', label: 'IPE Services', icon: <FileText className="h-4 w-4 shrink-0" />, route: '/ipe' },
    { href: '/modification-ipe', label: 'Modification IPE', icon: <FileSignature className="h-4 w-4 shrink-0" />, route: '/modification-ipe' },
    { href: '/jamb', label: 'JAMB Services', icon: <GraduationCap className="h-4 w-4 shrink-0" />, route: '/jamb' },
    { href: '/correction', label: 'Data Correction', icon: <FileEdit className="h-4 w-4 shrink-0" />, route: '/correction' },
    { href: '/enrollment', label: 'NIN Enrollment', icon: <UserPlus className="h-4 w-4 shrink-0" />, route: '/enrollment' },
    { href: '/bulk-sms', label: 'Bulk SMS', icon: <MessageSquare className="h-4 w-4 shrink-0" />, route: '/bulk-sms' },
    { href: '/delink', label: 'Self Service Delink', icon: <Unlink className="h-4 w-4 shrink-0" />, route: '/delink' },
    { href: '/developer/documentation/', label: 'Developer API', icon: <CodeXml className="h-4 w-4 shrink-0" />, route: '/developer' },
  ];

  const supportLinks = [
    { href: 'https://chat.whatsapp.com/DP21bGx0B263loVon1FBBT?s=cl&p=a&ilr=4', label: 'WhatsApp Group', icon: <MessageCircle className="h-4 w-4 shrink-0 text-[#25d366]" />, isExternal: true },
    { href: '/contact', label: 'Contact Us', icon: <Headphones className="h-4 w-4 shrink-0" />, route: '/contact' },
    { href: '/blog', label: 'Blog', icon: <BookOpen className="h-4 w-4 shrink-0" />, route: '/blog' },
    { href: '/fund', label: 'Fund Wallet', icon: <Wallet className="h-4 w-4 shrink-0" />, route: '/fund' },
    { href: '/change-password', label: 'Change Password', icon: <KeyRound className="h-4 w-4 shrink-0" />, route: '/change-password' },
  ];

  return (
    <>
      {/* Mobile Overlay */}
      {isSidebarOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs lg:hidden transition-opacity"
          onClick={closeSidebar}
          aria-hidden="true"
        />
      )}

      {/* Sidebar Navigation */}
      <aside
        className={cn(
          'fixed top-0 bottom-0 left-0 z-50 w-[270px] max-w-[85vw] p-2.5 sm:p-3 transition-transform duration-300 ease-in-out lg:translate-x-0',
          isSidebarOpen ? 'translate-x-0' : '-translate-x-full'
        )}
      >
        <div className="flex h-full flex-col overflow-hidden rounded-2xl border border-black/10 bg-white shadow-sm">
          {/* Brand Logo Header */}
          <div className="flex items-center justify-between border-b border-black/10 px-5 py-4">
            <Link href="/dashboard" className="flex items-center gap-2" onClick={closeSidebar}>
              <div className="text-xl font-black tracking-tight select-none">
                <span className="text-[#008751]">my</span>
                <span className="text-[#F2A900]">nin</span>
                <span className="text-[#1b1b1b]">verify</span>
              </div>
            </Link>
            <button
              onClick={closeSidebar}
              className="rounded-lg p-1 text-gray-500 hover:bg-gray-100 lg:hidden"
              aria-label="Close navigation"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Navigation Items List */}
          <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-3 text-xs">
            {mainLinks.map((item) => {
              const isActive = cleanPath === item.route || cleanPath.startsWith(item.route + '/');
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={closeSidebar}
                  className={cn(
                    'flex items-center gap-3 rounded-lg px-3 py-2.5 font-medium transition-all',
                    isActive
                      ? 'bg-[#e6f5ed] text-[#008751] font-semibold'
                      : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'
                  )}
                >
                  <div
                    className={cn(
                      'flex h-7 w-7 items-center justify-center rounded-md transition-colors',
                      isActive ? 'bg-[#008751] text-white' : 'bg-gray-100 text-gray-500'
                    )}
                  >
                    {item.icon}
                  </div>
                  <span className="truncate text-sm">{item.label}</span>
                </Link>
              );
            })}

            {/* Support Header */}
            <div className="px-3 pt-4 pb-1 text-[11px] font-bold uppercase tracking-wider text-gray-400">
              Support
            </div>

            {supportLinks.map((item) => {
              if (item.isExternal) {
                return (
                  <a
                    key={item.href}
                    href={item.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={closeSidebar}
                    className="flex items-center gap-3 rounded-lg px-3 py-2.5 font-medium transition-all text-gray-600 hover:bg-emerald-50 hover:text-[#008751] cursor-pointer"
                  >
                    <div className="flex h-7 w-7 items-center justify-center rounded-md bg-[#25d366]/15 text-[#25d366]">
                      {item.icon}
                    </div>
                    <span className="truncate text-sm font-semibold text-gray-800">{item.label}</span>
                  </a>
                );
              }

              const isActive = cleanPath === item.route || cleanPath.startsWith(item.route + '/');
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={closeSidebar}
                  className={cn(
                    'flex items-center gap-3 rounded-lg px-3 py-2.5 font-medium transition-all',
                    isActive
                      ? 'bg-[#e6f5ed] text-[#008751] font-semibold'
                      : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'
                  )}
                >
                  <div
                    className={cn(
                      'flex h-7 w-7 items-center justify-center rounded-md transition-colors',
                      isActive ? 'bg-[#008751] text-white' : 'bg-gray-100 text-gray-500'
                    )}
                  >
                    {item.icon}
                  </div>
                  <span className="truncate text-sm">{item.label}</span>
                </Link>
              );
            })}

            {/* Partner / Affiliate Program (Ini Essien Only) */}
            {isIniEssien && (
              <div className="pt-3">
                <div className="px-3 pb-1 text-[11px] font-bold uppercase tracking-wider text-amber-700">
                  Partner Program
                </div>
                <Link
                  href="/affiliate"
                  onClick={closeSidebar}
                  className={cn(
                    'flex items-center justify-between rounded-lg px-3 py-2.5 font-medium transition-all',
                    cleanPath === '/affiliate'
                      ? 'bg-amber-50 text-amber-800 font-semibold'
                      : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'
                  )}
                >
                  <div className="flex items-center gap-3">
                    <div className="flex h-7 w-7 items-center justify-center rounded-md bg-amber-100 text-amber-700">
                      <Share2 className="h-4 w-4" />
                    </div>
                    <span className="text-sm font-semibold">Affiliate / Referrals</span>
                  </div>
                  <span className="rounded bg-amber-600 px-1.5 py-0.5 text-[9px] font-bold text-white uppercase">
                    Partner
                  </span>
                </Link>
              </div>
            )}

            {/* Admin Link (Admin only) */}
            {isAdmin && (
              <div className="pt-3">
                <div className="px-3 pb-1 text-[11px] font-bold uppercase tracking-wider text-purple-700">
                  System Administration
                </div>
                <Link
                  href="/admin"
                  onClick={closeSidebar}
                  className={cn(
                    'flex items-center justify-between rounded-lg px-3 py-2.5 font-medium transition-all',
                    cleanPath === '/admin'
                      ? 'bg-purple-50 text-purple-700 font-semibold'
                      : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'
                  )}
                >
                  <div className="flex items-center gap-3">
                    <div className="flex h-7 w-7 items-center justify-center rounded-md bg-purple-100 text-purple-700">
                      <Crown className="h-4 w-4" />
                    </div>
                    <span className="text-sm font-semibold">Admin Panel</span>
                  </div>
                  <span className="rounded bg-purple-700 px-1.5 py-0.5 text-[9px] font-bold text-white uppercase">
                    Admin
                  </span>
                </Link>
              </div>
            )}
          </nav>

          {/* Sidenav Footer: Sticky Dot & Wallet Widget */}
          <div className="border-t border-black/10 p-3 space-y-2.5">
            {isNativeApp && (
              <div className="rounded-xl bg-[#008751]/10 border border-[#008751]/25 p-2.5 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#008751] text-white">
                    <span className="h-2 w-2 rounded-full bg-white animate-pulse" />
                  </div>
                  <div>
                    <div className="text-xs font-bold text-gray-900">24/7 Sticky Dot</div>
                    <div className="text-[10px] text-gray-600">Floats over all apps</div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={toggleStickyDot}
                  className={cn(
                    "px-2.5 py-1 text-[10px] font-black tracking-wider uppercase rounded-lg transition-all",
                    isDotActive
                      ? "bg-[#008751] text-white shadow-xs"
                      : "bg-gray-200 text-gray-600 hover:bg-gray-300"
                  )}
                >
                  {isDotActive ? "ACTIVE" : "OFF"}
                </button>
              </div>
            )}

            {!isNativeApp && (
              <a
                href="/downloads/myninverify.apk"
                download="myninverify.apk"
                className="group flex items-center justify-between rounded-xl bg-gradient-to-r from-[#004d2e] via-[#008751] to-[#00b36b] p-3 text-white shadow-md hover:brightness-110 active:scale-[0.98] transition-all"
              >
                <div className="flex items-center gap-2.5">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/20 text-white shadow-xs">
                    <Smartphone className="h-4 w-4" />
                  </div>
                  <div className="flex flex-col">
                    <span className="text-xs font-bold leading-tight">Install Mobile App</span>
                    <span className="text-[10px] text-emerald-100 font-medium">Get 24/7 Sticky Screen Dot</span>
                  </div>
                </div>
                <Download className="h-4 w-4 shrink-0 opacity-90 group-hover:translate-y-0.5 transition-transform" />
              </a>
            )}

            <Link
              href="/fund"
              className="flex items-center gap-3 rounded-xl bg-[#e6f5ed] p-3 transition-colors hover:bg-[#d8efe2]"
            >
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#008751] text-white shadow-xs">
                <Wallet className="h-4 w-4" />
              </div>
              <div className="flex flex-col overflow-hidden">
                <span className="text-[11px] font-medium text-gray-600">Wallet Balance</span>
                <span className="truncate text-sm font-black text-[#008751]">
                  {formatMoney(currentUser?.wallet_balance)}
                </span>
              </div>
            </Link>
          </div>
        </div>
      </aside>
    </>
  );
}
