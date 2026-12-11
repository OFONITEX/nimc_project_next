'use client';

import * as React from 'react';

export function WhatsAppFloatingButton() {
  const whatsappNumber = '2348167112462'; // 08167112462 in international format
  const defaultMessage = encodeURIComponent(
    'Hello OFONiTech, I need assistance with my NIN verification / account.'
  );
  const whatsappUrl = `https://wa.me/${whatsappNumber}?text=${defaultMessage}`;

  return (
    <aside
      aria-label="Contact Support"
      className="fixed bottom-[70px] right-2.5 sm:bottom-4 sm:right-4 z-40 flex items-center justify-center group"
    >
      {/* Tooltip on hover */}
      <div
        role="tooltip"
        className="pointer-events-none absolute right-12 rounded-xl bg-gray-900 px-3 py-1.5 text-xs font-semibold text-white shadow-lg opacity-0 transition-opacity duration-200 group-hover:opacity-100 whitespace-nowrap"
      >
        Chat with Support
        <span className="block text-[10px] text-emerald-400 font-mono">08167112462</span>
      </div>

      {/* Compact Floating Circular WhatsApp Button */}
      <a
        href={whatsappUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="relative flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-full bg-[#25D366]/90 hover:bg-[#25D366] text-white shadow-md transition-all duration-200 hover:scale-105 hover:shadow-lg active:scale-95 focus:outline-none focus:ring-2 focus:ring-[#25D366]/40 cursor-pointer"
        aria-label="Chat on WhatsApp (08167112462)"
        title="Chat on WhatsApp: 08167112462"
      >
        {/* WhatsApp Vector Icon */}
        <svg
          className="relative h-4 w-4 sm:h-5 sm:w-5 fill-current"
          viewBox="0 0 24 24"
          xmlns="http://www.w3.org/2000/svg"
        >
          <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91C2.13 13.66 2.59 15.36 3.45 16.86L2.05 22L7.3 20.62C8.75 21.41 10.38 21.83 12.04 21.83C17.5 21.83 21.95 17.38 21.95 11.92C21.95 9.27 20.92 6.78 19.05 4.91C17.18 3.03 14.69 2 12.04 2M12.05 3.67C14.25 3.67 16.31 4.53 17.87 6.09C19.42 7.65 20.28 9.72 20.28 11.92C20.28 16.46 16.58 20.15 12.04 20.15C10.56 20.15 9.11 19.76 7.85 19.01L7.55 18.83L4.43 19.65L5.26 16.61L5.06 16.29C4.24 14.99 3.8 13.47 3.8 11.91C3.81 7.37 7.5 3.67 12.05 3.67M9.53 7.34C9.33 7.34 9.01 7.42 8.74 7.71C8.47 8 7.72 8.7 7.72 10.12C7.72 11.54 8.76 12.91 8.9 13.1C9.05 13.29 11.1 16.46 14.23 17.81C14.97 18.13 15.55 18.32 16 18.47C16.74 18.7 17.42 18.67 17.96 18.59C18.56 18.5 19.79 17.84 20.05 17.12C20.31 16.4 20.31 15.78 20.23 15.65C20.15 15.52 19.95 15.45 19.65 15.3C19.35 15.15 17.88 14.43 17.61 14.33C17.34 14.23 17.14 14.18 16.94 14.48C16.74 14.78 16.18 15.45 16 15.65C15.83 15.85 15.66 15.88 15.36 15.73C15.06 15.58 14.11 15.27 12.98 14.26C12.1 13.47 11.51 12.5 11.36 12.25C11.21 12 11.34 11.87 11.49 11.72C11.63 11.59 11.8 11.37 11.95 11.19C12.1 11.02 12.15 10.89 12.25 10.69C12.35 10.49 12.3 10.32 12.23 10.17C12.15 10.02 11.55 8.56 11.31 7.96C11.07 7.38 10.82 7.46 10.64 7.45C10.47 7.44 10.27 7.44 10.07 7.44C9.88 7.44 9.57 7.51 9.53 7.34Z" />
        </svg>
      </a>
    </aside>
  );
}

