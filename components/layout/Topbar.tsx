'use client';

import * as React from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { Menu, LogOut, Crown, UserCheck, Download, CheckCircle2, ShieldCheck } from 'lucide-react';
import { useAppDispatch, useAppSelector } from '@/redux/hooks';
import { toggleSidebar } from '@/redux/slices/uiSlice';
import { clearAuth } from '@/redux/slices/authSlice';
import { supabase } from '@/lib/supabase/client';
import { getInitials } from '@/helpers/format/getInitials';

function normalizeAvatarSrc(raw: any): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed === 'null' || trimmed === 'undefined') return null;
  if (
    trimmed.startsWith('data:image/') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('/img/') ||
    trimmed.startsWith('/slip/') ||
    trimmed.startsWith('/api/')
  ) {
    return trimmed;
  }
  const cleanB64 = trimmed.replace(/[\r\n\s"']/g, '');
  if (!cleanB64) return null;
  if (cleanB64.startsWith('iVBOR')) return `data:image/png;base64,${cleanB64}`;
  return `data:image/jpeg;base64,${cleanB64}`;
}

export function Topbar() {
  const pathname = usePathname();
  const router = useRouter();
  const dispatch = useAppDispatch();
  const currentUser = useAppSelector((state) => state.auth.currentUser);

  const [isNativeApp, setIsNativeApp] = React.useState(false);
  const [cachedPhoto, setCachedPhoto] = React.useState<string | null>(null);
  const [imgError, setImgError] = React.useState(false);
  const [isDropdownOpen, setIsDropdownOpen] = React.useState(false);
  const dropdownRef = React.useRef<HTMLDivElement>(null);

  const storedVerified = typeof window !== 'undefined' && currentUser?.id ? (() => {
    try {
      // Remove legacy global keys so another user's photo can never leak across logins
      localStorage.removeItem('nin_verified_photo');
      localStorage.removeItem('nin_verified_data');
      const raw = localStorage.getItem(`nin_verified_data_${currentUser.id}`);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!currentUser?.email && !currentUser?.id) return null;
      if (currentUser?.email && (!parsed.email || parsed.email.toLowerCase() !== currentUser.email.toLowerCase())) {
        return null;
      }
      if (currentUser?.id && (!parsed.userId || parsed.userId !== currentUser.id)) {
        return null;
      }
      if (parsed.nin && parsed.accountNumber && parsed.accountNumber === String(parsed.nin).slice(-10)) {
        return null;
      }
      return parsed;
    } catch { return null; }
  })() : null;

  const rawDisplayPhoto =
    currentUser?.nin_photo ||
    currentUser?.photo ||
    currentUser?.user_metadata?.nin_photo ||
    currentUser?.user_metadata?.photo ||
    (storedVerified ? storedVerified.photo : null) ||
    null;

  const displayPhoto = normalizeAvatarSrc(rawDisplayPhoto);

  React.useEffect(() => {
    setImgError(false);
  }, [displayPhoto]);

  // Strictly check if user has actually verified their NIN
  const isNinVerified = Boolean(
    Boolean(displayPhoto) ||
    currentUser?.user_metadata?.nin_verified ||
    currentUser?.kyc_status === 'verified' ||
    storedVerified?.kycStatus === 'verified' ||
    (currentUser?.nin && String(currentUser.nin).replace(/\D/g, '').length === 11) ||
    (currentUser?.monnify_account_number && currentUser.monnify_account_number.length >= 10) ||
    (storedVerified?.accountNumber && String(storedVerified.accountNumber).length >= 10)
  );

  React.useEffect(() => {
    setIsNativeApp(typeof window !== 'undefined' && !!(window as any).AndroidApp);
    if (typeof window !== 'undefined') {
      localStorage.removeItem('nin_verified_photo');
      localStorage.removeItem('nin_verified_data');
    }
    setCachedPhoto(null);
  }, [currentUser?.id, currentUser?.email]);

  React.useEffect(() => {
    if (displayPhoto) {
      setImgError(false);
    }
  }, [displayPhoto]);

  // Close dropdown when clicking outside
  React.useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsDropdownOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const isLocalhost =
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

  const effectiveUser = currentUser || (isLocalhost ? {
    email: 'brinoekanem@gmail.com',
    full_name: 'Developer Admin',
    firstname: 'Developer',
    role: 'admin',
    wallet_balance: 50000,
  } : null);

  if (!effectiveUser) return null;

  const isAdmin =
    effectiveUser.email?.toLowerCase().trim() === 'brinoekanem@gmail.com' || effectiveUser.role === 'admin';
  const isAgent = effectiveUser.role === 'agent';



  const handleLogout = async () => {
    if (typeof window !== 'undefined') {
      localStorage.removeItem('portal_last_activity_timestamp');
      localStorage.removeItem('nin_verified_photo');
      localStorage.removeItem('nin_verified_data');
      if (currentUser?.id) {
        localStorage.removeItem(`nin_verified_data_${currentUser.id}`);
      }
      sessionStorage.removeItem('portal_inactivity_logout');
    }
    await supabase.auth.signOut();
    dispatch(clearAuth());
    router.push('/login');
  };

  const getPageTitle = (path: string) => {
    if (path.startsWith('/verify')) return 'NIN Verification';
    if (path.startsWith('/validation')) return 'NIN Validation';
    if (path.startsWith('/personalization')) return 'Personalization';
    if (path.startsWith('/bvn')) return 'BVN Verification';
    if (path.startsWith('/ipe')) return 'IPE Services';
    if (path.startsWith('/jamb')) return 'JAMB Services';
    if (path.startsWith('/enrollment')) return 'NIN Enrollment';
    if (path.startsWith('/bulk-sms')) return 'Bulk SMS';
    if (path.startsWith('/fund')) return 'Fund Wallet';
    if (path.startsWith('/developer')) return 'Developer Documentation';
    if (path.startsWith('/logs')) return 'Verification Logs';
    if (path.startsWith('/admin')) return 'Admin Panel';
    if (path.startsWith('/change-password')) return 'Change Password';
    if (path.startsWith('/contact')) return 'Contact Us';
    if (path.startsWith('/blog')) return 'Blog';
    return 'Dashboard';
  };

  const initials = getInitials(effectiveUser.full_name || effectiveUser.email);

  return (
    <header className="sticky top-0 z-30 flex h-16 w-full items-center justify-between border-b border-black/10 bg-white/95 pl-3 pr-2 sm:pl-6 sm:pr-4 backdrop-blur-md">
      {/* Left: Hamburger & Breadcrumb */}
      <div className="flex items-center gap-2 sm:gap-3 min-w-0">
        <button
          onClick={() => dispatch(toggleSidebar())}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-gray-200 text-gray-600 hover:bg-gray-100 hover:text-gray-900 lg:hidden transition-colors cursor-pointer"
          aria-label="Toggle Navigation"
        >
          <Menu className="h-5 w-5" />
        </button>

        <div className="flex items-center gap-1.5 sm:gap-2 text-xs text-gray-500 min-w-0">
          <span className="font-medium text-gray-400 hidden sm:inline">Pages</span>
          <span className="opacity-40 hidden sm:inline">›</span>
          <span className="font-semibold text-gray-900 truncate max-w-[110px] sm:max-w-none">{getPageTitle(pathname)}</span>
        </div>
      </div>

      {/* Right: Install App, Badges, Logout, 24/7 Support Desk, & Verified Citizen Profile (Photo pinned extreme top-right) */}
      <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
        {/* Install App Quick Action (for Web Browser users) */}
        {!isNativeApp && (
          <a
            href="/downloads/myninverify.apk"
            download="myninverify.apk"
            className="hidden md:flex items-center gap-1.5 rounded-lg bg-[#e6f5ed] border border-[#008751]/30 px-2.5 py-1.5 text-xs font-bold text-[#008751] transition-all hover:bg-[#008751] hover:text-white shadow-2xs"
            title="Download & Install myninverify Android App"
          >
            <Download className="h-3.5 w-3.5 shrink-0" />
            <span className="hidden sm:inline">Install App</span>
          </a>
        )}

        {/* Role Badge */}
        {isAdmin && (
          <span className="hidden sm:inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-purple-600 to-purple-800 px-2.5 py-0.5 text-[10px] font-bold text-white shadow-xs">
            <Crown className="h-3 w-3 text-amber-300" /> Admin
          </span>
        )}
        {!isAdmin && isAgent && (
          <span className="hidden sm:inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-sky-600 to-sky-800 px-2.5 py-0.5 text-[10px] font-bold text-white shadow-xs">
            <UserCheck className="h-3 w-3" /> Agent
          </span>
        )}

        {/* Logout Quick Button (desktop) */}
        <button
          onClick={handleLogout}
          className="hidden md:flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-2 py-1.5 text-xs font-semibold text-gray-600 transition-all hover:border-red-300 hover:bg-red-50 hover:text-red-600 cursor-pointer"
          title="Logout"
        >
          <LogOut className="h-3.5 w-3.5" />
          <span className="hidden lg:inline">Logout</span>
        </button>

        {/* Extreme Top Right: Verified Citizen Name/Email (left) + Passport Photo (far right corner) */}
        <div className="relative" ref={dropdownRef}>
          <button
            onClick={() => setIsDropdownOpen(!isDropdownOpen)}
            className="relative flex items-center gap-2 sm:gap-2.5 rounded-xl pl-1.5 pr-0.5 py-1 text-right transition-all focus:outline-hidden focus:ring-2 focus:ring-[#2563eb]/40 hover:bg-gray-50 cursor-pointer group"
            title={effectiveUser.full_name || 'Account Menu'}
            aria-label="User Account Menu"
          >
            {/* Verified Name & Email aligned beside the extreme-right passport photo */}
            {isNinVerified && (
              <div className="min-w-0 max-w-[115px] sm:max-w-[185px] flex flex-col items-end justify-center text-right">
                <div className="flex items-center justify-end gap-1 min-w-0 w-full">
                  <span className="block text-xs sm:text-sm font-bold text-[#2563eb] leading-tight truncate">
                    {(currentUser?.user_metadata?.nin_citizen_name &&
                    !/\bMYNINVERIFY$/i.test(String(currentUser.user_metadata.nin_citizen_name))
                      ? currentUser.user_metadata.nin_citizen_name
                      : storedVerified?.citizenName && !/\bMYNINVERIFY$/i.test(String(storedVerified.citizenName))
                      ? storedVerified.citizenName
                      : effectiveUser.full_name) || 'Verified User'}
                  </span>
                  <CheckCircle2
                    className="h-3.5 w-3.5 shrink-0 text-emerald-600"
                    aria-label="NIN Verified"
                  />
                </div>
                <span className="block text-[11px] text-gray-500 leading-tight truncate mt-0.5 max-w-full">
                  {effectiveUser.email}
                </span>
              </div>
            )}

            <div className="relative shrink-0">
              <div
                className={`relative flex h-11 w-11 items-center justify-center rounded-full overflow-hidden shadow-xs transition-all ${
                  displayPhoto && !imgError
                    ? 'bg-gray-100 ring-1 ring-black/10 group-hover:ring-[#2563eb]/40'
                    : 'border-2 border-emerald-600/30 bg-emerald-50 ring-2 ring-emerald-500/20 group-hover:ring-emerald-500/40'
                }`}
              >
                {displayPhoto && !imgError ? (
                  <img
                    src={displayPhoto}
                    alt={effectiveUser.full_name || 'Verified Citizen'}
                    onError={() => setImgError(true)}
                    className="h-full w-full object-cover object-center scale-[1.08] contrast-[1.08] saturate-[1.06] brightness-[0.99]"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center bg-[#008751] text-xs font-bold text-white">
                    {initials}
                  </div>
                )}
              </div>

              {/* Verified badge on initials fallback when no photo is loaded */}
              {isNinVerified && (!displayPhoto || imgError) && (
                <span
                  className="absolute -bottom-0.5 -right-0.5 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-emerald-600 border-2 border-white text-white shadow-xs"
                  title="NIN Verified Citizen"
                >
                  <CheckCircle2 className="h-2.5 w-2.5" />
                </span>
              )}
            </div>
          </button>

          {/* Interactive Profile Dropdown */}
          {isDropdownOpen && (
            <div className="absolute right-0 mt-2 w-72 rounded-2xl bg-white shadow-2xl border border-gray-100 p-2.5 z-50 animate-in fade-in slide-in-from-top-2 duration-150">
              <div className="flex items-center gap-3 p-2 border-b border-gray-100">
                <div className="h-16 w-14 shrink-0 rounded-xl overflow-hidden border border-black/10 bg-gray-50 shadow-xs">
                  {displayPhoto && !imgError ? (
                    <img
                      src={displayPhoto}
                      alt={effectiveUser.full_name || 'Verified Citizen'}
                      className="h-full w-full object-cover object-center contrast-[1.08] saturate-[1.06] brightness-[0.99]"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center bg-[#008751] text-sm font-bold text-white">
                      {initials}
                    </div>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1 text-xs font-bold text-gray-900 truncate">
                    <span className="truncate">{effectiveUser.full_name}</span>
                    {isNinVerified && <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 shrink-0" />}
                  </div>
                  <div className="text-[11px] text-gray-500 truncate mt-0.5">{effectiveUser.email}</div>
                  <div className="mt-1">
                    {isNinVerified ? (
                      <span className="inline-flex items-center text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200/60 rounded-md px-1.5 py-0.5">
                        ✓ NIN Verified
                      </span>
                    ) : (
                      <span className="inline-flex items-center text-[10px] font-bold text-amber-800 bg-amber-50 border border-amber-200/60 rounded-md px-1.5 py-0.5">
                        Pending NIN Verification
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="py-1">
                <button
                  onClick={handleLogout}
                  className="w-full flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>Logout</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
