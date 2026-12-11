'use client';

import * as React from 'react';
import { Eye, X, User, RefreshCw, Loader2 } from 'lucide-react';
import { ParsedValidationReport } from '@/lib/validationReport';

export interface ValidationResponseModalProps {
  isOpen: boolean;
  report: ParsedValidationReport | null;
  isRefreshing?: boolean;
  onRefresh?: () => void;
  onClose: () => void;
}

export function ValidationResponseModal({
  isOpen,
  report,
  isRefreshing = false,
  onRefresh,
  onClose,
}: ValidationResponseModalProps) {
  const [imgError, setImgError] = React.useState(false);

  React.useEffect(() => {
    setImgError(false);
  }, [report?.id, report?.photo]);

  if (!isOpen || !report) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-150">
      <div
        className="fixed inset-0 bg-black/55 backdrop-blur-xs transition-opacity"
        onClick={onClose}
      />

      <div className="relative z-50 w-full max-w-lg rounded-2xl border border-gray-200 bg-white shadow-2xl overflow-hidden animate-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-50 border border-blue-100 text-[#2563eb]">
              <Eye className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-extrabold text-gray-900 leading-tight">
                Validation Response
              </h3>
              <p className="text-xs text-gray-500 mt-0.5">
                Validation result details
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {onRefresh && (
              <button
                type="button"
                onClick={onRefresh}
                disabled={isRefreshing}
                className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-[#2563eb] transition-colors cursor-pointer disabled:opacity-50"
                title="Refresh live from provider"
                aria-label="Refresh status"
              >
                {isRefreshing ? (
                  <Loader2 className="h-4 w-4 animate-spin text-[#2563eb]" />
                ) : (
                  <RefreshCw className="h-4 w-4" />
                )}
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-700 transition-colors cursor-pointer"
              aria-label="Close modal"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-5 space-y-5">
          {/* Centered Citizen Passport Portrait */}
          {report.photo && !imgError && (
            <div className="flex justify-center">
              <div className="h-28 w-28 rounded-xl overflow-hidden border border-gray-200 bg-gray-50 shadow-xs flex items-center justify-center">
                <img
                  src={report.photo}
                  alt={report.reply || report.nin}
                  onError={() => setImgError(true)}
                  className="h-full w-full object-cover object-center"
                />
              </div>
            </div>
          )}

          {/* Structured 3-Row Result Table matching Screenshot 1 */}
          <div className="rounded-xl border border-gray-200 bg-gray-50/70 divide-y divide-gray-200/80 overflow-hidden">
            <div className="flex items-center justify-between gap-4 px-4 py-3">
              <span className="text-[11px] font-bold uppercase tracking-wider text-gray-500 shrink-0">
                REASON
              </span>
              <span className="text-xs sm:text-sm font-bold text-rose-600 text-right">
                {report.reason || 'No record found'}
              </span>
            </div>

            <div className="flex items-center justify-between gap-4 px-4 py-3">
              <span className="text-[11px] font-bold uppercase tracking-wider text-gray-500 shrink-0">
                REPLY
              </span>
              <span
                className={`text-xs sm:text-sm font-bold text-right break-words ${
                  report.reply ? 'text-emerald-600' : 'text-gray-500 font-medium'
                }`}
              >
                {report.reply || 'Pending provider reply'}
              </span>
            </div>

            <div className="flex items-center justify-between gap-4 px-4 py-3">
              <span className="text-[11px] font-bold uppercase tracking-wider text-gray-500 shrink-0">
                TRACKING ID
              </span>
              <span className="text-xs sm:text-sm font-bold font-mono text-gray-900 text-right break-all">
                {report.trackingId || report.reference || 'Pending'}
              </span>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 pb-5">
          <button
            type="button"
            onClick={onClose}
            className="w-full h-11 rounded-xl bg-[#2563eb] hover:bg-[#1d4ed8] text-white font-bold text-sm shadow-xs transition-all active:scale-[0.99] cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
