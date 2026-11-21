'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAppSelector } from '@/redux/hooks';
import { ShieldCheck, Wallet, FileText, Smartphone, X, Sparkles, Download } from 'lucide-react';

export function DraggableFloatingDot() {
  const currentUser = useAppSelector((state) => state.auth.currentUser);
  const pathname = usePathname();

  // Initial target gating: strictly for brinoekanem@gmail.com (or test query ?test_dot=true)
  const [isAuthorized, setIsAuthorized] = React.useState(false);
  const [position, setPosition] = React.useState<{ x: number; y: number }>({ x: 16, y: 220 });
  const [isDragging, setIsDragging] = React.useState(false);
  const [isIdle, setIsIdle] = React.useState(false);
  const [isMenuOpen, setIsMenuOpen] = React.useState(false);
  const [dockSide, setDockSide] = React.useState<'left' | 'right'>('left');
  const [isNativeApp, setIsNativeApp] = React.useState(false);
  const [isOverlayActive, setIsOverlayActive] = React.useState(true);

  const dragStartRef = React.useRef<{ x: number; y: number; startPosX: number; startPosY: number; hasMoved: boolean }>({
    x: 0,
    y: 0,
    startPosX: 0,
    startPosY: 0,
    hasMoved: false,
  });
  const idleTimerRef = React.useRef<NodeJS.Timeout | null>(null);

  // Check auth gating & restore saved position
  React.useEffect(() => {
    if (typeof window === 'undefined') return;

    // Detect if running inside native Android wrapper app
    const hasBridge = typeof window !== 'undefined' && !!(window as any).AndroidApp;
    setIsNativeApp(hasBridge);
    if (hasBridge && (window as any).AndroidApp.isFloatingDotActive) {
      try {
        setIsOverlayActive((window as any).AndroidApp.isFloatingDotActive());
      } catch {}
    }

    // Universal: enabled for all accounts across the platform
    setIsAuthorized(true);

    // Restore resting position if stored
    try {
      const saved = localStorage.getItem('ofonitech_dot_pos');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (typeof parsed.x === 'number' && typeof parsed.y === 'number') {
          const screenW = window.innerWidth;
          const screenH = window.innerHeight;
          const safeX = Math.min(Math.max(12, parsed.x), screenW - 48);
          const safeY = Math.min(Math.max(60, parsed.y), screenH - 120);
          setPosition({ x: safeX, y: safeY });
          setDockSide(safeX > screenW / 2 ? 'right' : 'left');
        }
      } else {
        // Default position: right side, around middle
        const screenW = window.innerWidth;
        const defaultX = screenW > 100 ? screenW - 52 : 16;
        setPosition({ x: defaultX, y: 240 });
        setDockSide('right');
      }
    } catch {
      // Ignore parse error
    }
  }, [currentUser]);

  // Idle timer to dim the dot when not interacted with
  const resetIdleTimer = React.useCallback(() => {
    setIsIdle(false);
    if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
    idleTimerRef.current = setTimeout(() => {
      setIsIdle(true);
    }, 3500);
  }, []);

  React.useEffect(() => {
    resetIdleTimer();
    return () => {
      if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
    };
  }, [resetIdleTimer, pathname]);

  // Handle Touch/Mouse Start
  const handleStart = (clientX: number, clientY: number) => {
    resetIdleTimer();
    dragStartRef.current = {
      x: clientX,
      y: clientY,
      startPosX: position.x,
      startPosY: position.y,
      hasMoved: false,
    };
    setIsDragging(true);
  };

  // Handle Touch/Mouse Move
  const handleMove = (clientX: number, clientY: number) => {
    if (!isDragging || typeof window === 'undefined') return;

    const dx = clientX - dragStartRef.current.x;
    const dy = clientY - dragStartRef.current.y;

    if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
      dragStartRef.current.hasMoved = true;
    }

    const screenW = window.innerWidth;
    const screenH = window.innerHeight;

    // Constrain inside visible boundaries (dot diameter is 38px)
    const newX = Math.min(Math.max(8, dragStartRef.current.startPosX + dx), screenW - 46);
    const newY = Math.min(Math.max(50, dragStartRef.current.startPosY + dy), screenH - 100);

    setPosition({ x: newX, y: newY });
  };

  // Handle Touch/Mouse End (Edge Snapping)
  const handleEnd = () => {
    if (!isDragging) return;
    setIsDragging(false);

    if (typeof window === 'undefined') return;
    const screenW = window.innerWidth;
    const dotW = 38;

    // If user barely moved finger, treat it as a tap
    if (!dragStartRef.current.hasMoved) {
      setIsMenuOpen((prev) => !prev);
      resetIdleTimer();
      return;
    }

    // Snap to nearest edge (Left vs Right)
    const midPoint = screenW / 2;
    const snapToLeft = position.x + dotW / 2 < midPoint;
    const finalX = snapToLeft ? 10 : screenW - dotW - 10;

    setPosition((prev) => {
      const updated = { x: finalX, y: prev.y };
      try {
        localStorage.setItem('ofonitech_dot_pos', JSON.stringify(updated));
      } catch {}
      return updated;
    });
    setDockSide(snapToLeft ? 'left' : 'right');
    resetIdleTimer();
  };

  // Touch handlers
  const onTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length === 1) {
      handleStart(e.touches[0].clientX, e.touches[0].clientY);
    }
  };

  const onTouchMove = (e: React.TouchEvent) => {
    if (e.touches.length === 1) {
      handleMove(e.touches[0].clientX, e.touches[0].clientY);
    }
  };

  // Mouse handlers for desktop preview testing
  const onMouseDown = (e: React.MouseEvent) => {
    e.preventDefault();
    handleStart(e.clientX, e.clientY);

    const onMouseMove = (moveEvent: MouseEvent) => {
      handleMove(moveEvent.clientX, moveEvent.clientY);
    };

    const onMouseUp = () => {
      handleEnd();
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
  };

  if (!isAuthorized || isNativeApp) return null;

  return (
    <>
      {/* ── DRAGGABLE FLOATING DOT ── */}
      <div
        id="ofonitech-floating-dot"
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={handleEnd}
        onMouseDown={onMouseDown}
        style={{
          transform: `translate3d(${position.x}px, ${position.y}px, 0)`,
          transition: isDragging ? 'none' : 'transform 0.28s cubic-bezier(0.2, 0.9, 0.3, 1), opacity 0.3s ease',
        }}
        className={`fixed top-0 left-0 z-[9999] select-none touch-none cursor-grab active:cursor-grabbing flex items-center justify-center ${
          isIdle && !isMenuOpen && !isDragging ? 'opacity-40 hover:opacity-100' : 'opacity-100'
        }`}
        title="myninverify"
      >
        <div className="relative flex items-center justify-center">
          {/* Subtle Outer Glow Wave */}
          {!isIdle && (
            <span className="absolute -inset-1 rounded-full bg-[#008751]/30 blur-xs animate-pulse" />
          )}

          {/* The Physical Dot / Badge */}
          <div
            className={`h-9 w-9 rounded-full shadow-lg border border-white/50 flex items-center justify-center transition-transform ${
              isDragging ? 'scale-115 shadow-xl ring-2 ring-[#008751]/60' : 'hover:scale-105'
            } ${
              isMenuOpen
                ? 'bg-gray-900 text-white'
                : 'bg-gradient-to-tr from-[#004d2e] via-[#008751] to-[#00b36b] text-white shadow-[#008751]/40'
            }`}
          >
            {isMenuOpen ? (
              <X className="h-4 w-4" />
            ) : (
              <div className="flex flex-col items-center justify-center">
                <span className="h-2 w-2 rounded-full bg-white shadow-xs" />
                <span className="text-[7px] font-black tracking-tighter uppercase mt-0.5 leading-none opacity-90">
                  NIN
                </span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ── GLASSMORPHIC QUICK-DOCK MENU ── */}
      {isMenuOpen && (
        <div
          className="fixed inset-0 z-[9998] bg-black/25 backdrop-blur-[1.5px]"
          onClick={() => setIsMenuOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              top: `${Math.min(Math.max(60, position.y - 40), (typeof window !== 'undefined' ? window.innerHeight : 600) - 260)}px`,
              left: dockSide === 'left' ? `${position.x + 44}px` : undefined,
              right: dockSide === 'right' ? `${(typeof window !== 'undefined' ? window.innerWidth : 380) - position.x + 8}px` : undefined,
            }}
            className="fixed z-[9999] w-64 rounded-2xl bg-white/95 backdrop-blur-md p-3.5 shadow-2xl border border-gray-100 text-gray-900 animate-in fade-in zoom-in-95 duration-150"
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-gray-100 pb-2 mb-2">
              <div className="flex items-center gap-1.5">
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#008751] text-white">
                  <Sparkles className="h-3 w-3" />
                </span>
                <div>
                  <h4 className="text-xs font-bold text-gray-900 leading-tight">myninverify</h4>
                  <p className="text-[10px] text-gray-500">1-Tap Screen Shortcut</p>
                </div>
              </div>
              <button
                onClick={() => setIsMenuOpen(false)}
                className="rounded-lg p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Quick Actions */}
            <div className="space-y-1.5">
              <Link
                href="/verify"
                onClick={() => setIsMenuOpen(false)}
                className="flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-xs font-semibold text-gray-800 hover:bg-[#008751]/10 hover:text-[#008751] transition-colors"
              >
                <ShieldCheck className="h-4 w-4 text-[#008751]" />
                <span>Instant NIN Lookup</span>
              </Link>

              <Link
                href="/fund"
                onClick={() => setIsMenuOpen(false)}
                className="flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-xs font-semibold text-gray-800 hover:bg-[#008751]/10 hover:text-[#008751] transition-colors"
              >
                <Wallet className="h-4 w-4 text-[#008751]" />
                <span>Fund Wallet (Monnify)</span>
              </Link>

              <Link
                href="/logs"
                onClick={() => setIsMenuOpen(false)}
                className="flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-xs font-semibold text-gray-800 hover:bg-[#008751]/10 hover:text-[#008751] transition-colors"
              >
                <FileText className="h-4 w-4 text-[#008751]" />
                <span>Verification Logs & Slips</span>
              </Link>
            </div>

            {/* PWA / Screen Pin Info & Native Android App Integration */}
            <div className="mt-2.5 pt-2 border-t border-gray-100 space-y-2">
              {isNativeApp ? (
                <div className="rounded-xl bg-[#008751]/10 border border-[#008751]/25 p-2 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Smartphone className="h-4 w-4 text-[#008751] shrink-0" />
                    <div className="text-[10px] text-gray-700 leading-tight">
                      <strong className="text-gray-900 block font-semibold">24/7 Screen Dot</strong>
                      Floats over WhatsApp &amp; all apps
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const next = !isOverlayActive;
                      setIsOverlayActive(next);
                      if (next) {
                        (window as any).AndroidApp?.enableFloatingDot?.();
                      } else {
                        (window as any).AndroidApp?.disableFloatingDot?.();
                      }
                    }}
                    className={`px-2.5 py-1 text-[10px] font-black tracking-tight rounded-lg transition-all ${
                      isOverlayActive
                        ? 'bg-[#008751] text-white shadow-xs'
                        : 'bg-gray-200 text-gray-600 hover:bg-gray-300'
                    }`}
                  >
                    {isOverlayActive ? 'ACTIVE' : 'OFF'}
                  </button>
                </div>
              ) : (
                <>
                  <a
                    href="/downloads/myninverify.apk"
                    download="myninverify.apk"
                    className="w-full flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#004d2e] via-[#008751] to-[#00b36b] px-3 py-2 text-xs font-bold text-white shadow-md hover:brightness-110 active:scale-[0.98] transition-all"
                  >
                    <Download className="h-3.5 w-3.5 shrink-0" />
                    <span>Get myninverify Mobile App (.apk)</span>
                  </a>

                  <div className="rounded-xl bg-[#008751]/5 border border-[#008751]/20 p-2 flex items-center gap-2">
                    <Smartphone className="h-4 w-4 text-[#008751] shrink-0" />
                    <div className="text-[10px] text-gray-600 leading-tight">
                      <strong className="text-gray-900 block font-semibold">All-in-One App + 24/7 Sticky Dot</strong>
                      Install the official app with built-in floating dot across WhatsApp &amp; home screen.
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
