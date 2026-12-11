'use client';

import * as React from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useAppSelector } from '@/redux/hooks';
import { Sidebar } from './Sidebar';
import { Topbar } from './Topbar';
import { MobileBottomNav } from './MobileBottomNav';
import { DraggableFloatingDot } from '@/components/modules/pwa/DraggableFloatingDot';
import { Loader2 } from 'lucide-react';

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const currentUser = useAppSelector((state) => state.auth.currentUser);
  const isLoading = useAppSelector((state) => state.auth.isLoading);

  const cleanPath = (pathname?.replace(/\/+$/, '') || '') || '/';
  const isAuthOrPublicPage =
    cleanPath === '/login' ||
    cleanPath === '/signup' ||
    cleanPath === '/forgot-password' ||
    cleanPath === '/reset-password';

  const isLocalhost =
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

  React.useEffect(() => {
    if (!isLocalhost && !isLoading && !currentUser && !isAuthOrPublicPage) {
      router.replace('/login');
    }
  }, [isLocalhost, isLoading, currentUser, isAuthOrPublicPage, router]);

  React.useEffect(() => {
    if (
      !isLoading &&
      currentUser &&
      (cleanPath === '/login' || cleanPath === '/signup' || cleanPath === '/forgot-password')
    ) {
      router.replace('/verify');
    }
  }, [isLoading, currentUser, cleanPath, router]);

  // Public routes (landing, login, signup) render clean without shell
  if (isAuthOrPublicPage) {
    return (
      <main className="min-h-screen">
        {children}
      </main>
    );
  }

  // If still checking auth session on protected routes, show brand loader
  if (isLoading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-background">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary mb-3">
          <Loader2 className="h-6 w-6 animate-spin" />
        </div>
        <div className="text-sm font-bold text-foreground">Loading identity portal...</div>
      </div>
    );
  }

  // If unauthenticated on protected route and redirection is in flight
  if (!currentUser && !isLocalhost) {
    return null;
  }

  return (
    <div className="min-h-screen bg-background flex w-full max-w-full overflow-x-hidden">
      {/* Sidebar Navigation */}
      <Sidebar />

      {/* Main Content Area */}
      <div className="flex flex-1 flex-col min-w-0 max-w-full transition-all duration-300 lg:pl-[270px]">
        <Topbar />
        <main className="flex-1 p-3 pb-28 sm:p-6 sm:pb-14 lg:p-8 lg:pb-12 min-w-0 max-w-full">
          {children}
        </main>
        <MobileBottomNav />
      </div>

      {/* Mobile Draggable Floating Dot (Available across all accounts) */}
      <DraggableFloatingDot />
    </div>
  );
}

