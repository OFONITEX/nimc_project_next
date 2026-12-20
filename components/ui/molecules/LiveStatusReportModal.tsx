'use client';

import * as React from 'react';
import {
  X,
  CheckCircle2,
  AlertCircle,
  Clock,
  RefreshCw,
  Download,
  CreditCard,
  Copy,
  Check,
  ShieldCheck,
  FileText,
  User,
  ExternalLink,
  Loader2
} from 'lucide-react';
import Link from 'next/link';
import { Zap, ArrowRight, AlertTriangle } from 'lucide-react';
import { Button } from '@/components/ui/atoms/Button';
import { Badge } from '@/components/ui/atoms/Badge';
import { extractCitizenDetails, getSelectedSlipType } from '@/lib/clientSlipGenerator';
import { downloadSlipDirectly } from '@/lib/downloadSlipPdf';

export interface LiveStatusReport {
  trackingId: string;
  reference?: string;
  serviceType: string;
  status: string;
  reply: string;
  downloadUrl?: string | null;
  refund?: {
    refunded: boolean;
    amount?: number;
    message?: string;
    already_refunded?: boolean;
    new_balance?: number;
  } | null;
  data?: {
    firstName?: string;
    first_name?: string;
    lastName?: string;
    last_name?: string;
    middleName?: string;
    middle_name?: string;
    idNumber?: string;
    nin?: string;
    dateOfBirth?: string;
    date_of_birth?: string;
    dob?: string;
    gender?: string;
    category?: string;
    slip_type?: string;
    photo?: string;
    image?: string;
    tracking_id?: string;
    reference?: string;
    name?: string;
    [key: string]: any;
  } | null;
  checkedAt?: string;
}

export interface LiveStatusReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  isLoading?: boolean;
  report: LiveStatusReport | null;
  onRefresh?: () => void;
}

export function LiveStatusReportModal({
  isOpen,
  onClose,
  isLoading = false,
  report,
  onRefresh,
}: LiveStatusReportModalProps) {
  const [copied, setCopied] = React.useState(false);
  const [downloadingType, setDownloadingType] = React.useState<string | null>(null);

  const handleModalSlipDownload = async (slipType?: 'PREMIUM' | 'STANDARD' | 'REGULAR') => {
    if (!report) return;
    const chosenType = (slipType || getSelectedSlipType(report)) as 'PREMIUM' | 'STANDARD' | 'REGULAR';
    setDownloadingType(chosenType);
    const tracking = (report.trackingId || report.reference || 'slip').replace(/[^a-zA-Z0-9]/g, '_');
    const cData = report.data || {};
    const details = extractCitizenDetails({ ...report, ...cData, tracking_id: tracking });
    const surname = (details.lastName || '').trim().replace(/[^a-zA-Z0-9]/g, '_');
    const firstname = (details.firstName || '').trim().replace(/[^a-zA-Z0-9]/g, '_');
    const namePrefix = [surname, firstname].filter(Boolean).join('_') || 'Citizen';
    const fName = `${namePrefix}_${chosenType}_Slip_${tracking}.pdf`;

    const rawDl =
      report.downloadUrl ||
      cData.download_url ||
      cData.pdf_url ||
      cData.slip_url ||
      (report as any)?.pdf_url ||
      null;
    const proxiedUrl = rawDl
      ? rawDl.startsWith('/api/download-pdf')
        ? `${rawDl}${rawDl.includes('tracking_id=') ? '' : `&tracking_id=${encodeURIComponent(tracking)}`}&filename=${encodeURIComponent(fName)}`
        : `/api/download-pdf?url=${encodeURIComponent(rawDl)}&tracking_id=${encodeURIComponent(tracking)}&filename=${encodeURIComponent(fName)}`
      : undefined;

    try {
      await downloadSlipDirectly({
        downloadUrl: proxiedUrl,
        fileName: fName,
        trackingId: tracking,
        citizenData: { ...report, ...cData, tracking_id: tracking },
        slipType: chosenType,
      });
    } catch (e: any) {
      console.warn('Modal slip download failed:', e);
    } finally {
      setDownloadingType(null);
    }
  };

  if (!isOpen) return null;

  const handleCopy = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const status = String(report?.status || 'pending').toLowerCase();
  const isCompleted =
    status.includes('clear') ||
    status.includes('complete') ||
    status.includes('success') ||
    status.includes('approv') ||
    status.includes('verified');
  const isNew = status.includes('new') || status.includes('queued');
  const isProcessing =
    isNew ||
    status.includes('process') ||
    status.includes('in-progress') ||
    status.includes('in progress') ||
    status.includes('review') ||
    status.includes('submitted') ||
    status.includes('pending');
  const isFailed =
    !isProcessing &&
    !isCompleted &&
    (status.includes('fail') ||
    status.includes('reject') ||
    status.includes('not found') ||
    status.includes('error'));

  const downloadUrl =
    report?.downloadUrl ||
    report?.data?.download_url ||
    report?.data?.pdf_url ||
    report?.data?.slip_url ||
    (report as any)?.pdf_url ||
    (report?.data as any)?.file;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-200">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/60 backdrop-blur-sm transition-opacity"
        onClick={onClose}
      />

      {/* Modal Dialog Card */}
      <div className="relative z-50 w-full max-w-lg rounded-2xl border border-border bg-card p-5 sm:p-6 shadow-2xl animate-in zoom-in-95 duration-150 max-h-[90vh] overflow-y-auto">
        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute right-4 top-4 rounded-full p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
          aria-label="Close"
        >
          <X className="h-5 w-5" />
        </button>

        {/* Header */}
        <div className="flex items-center gap-2.5 pb-4 border-b border-border">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#008751]/10 text-[#008751]">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-base font-extrabold text-foreground flex items-center gap-1.5">
              NIMC Gateway Status Report
            </h3>
            <p className="text-[11px] text-muted-foreground">
              Direct query from NIMC verification gateway
            </p>
          </div>
        </div>

        {/* Loading State */}
        {isLoading ? (
          <div className="py-12 flex flex-col items-center justify-center text-center space-y-3">
            <Loader2 className="h-8 w-8 animate-spin text-[#008751]" />
            <div className="space-y-1">
              <p className="text-sm font-bold text-foreground">
                Connecting to NIMC Server...
              </p>
              <p className="text-xs text-muted-foreground max-w-xs">
                Querying verification gateway records for{' '}
                <span className="font-mono font-semibold text-foreground">
                  {report?.trackingId || 'Tracking ID'}
                </span>
              </p>
            </div>
          </div>
        ) : report ? (
          <div className="space-y-4 pt-4">
            {/* Status Banner */}
            <div
              className={`rounded-xl border p-4 flex items-start gap-3 ${
                isCompleted
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                  : isProcessing
                  ? 'bg-sky-50 border-sky-200 text-sky-950'
                  : isFailed
                  ? 'bg-rose-50 border-rose-200 text-rose-950'
                  : 'bg-amber-50 border-amber-200 text-amber-950'
              }`}
            >
              <div className="shrink-0 mt-0.5">
                {isCompleted ? (
                  <CheckCircle2 className="h-6 w-6 text-emerald-600" />
                ) : isProcessing ? (
                  <RefreshCw className="h-6 w-6 text-sky-600 animate-spin" />
                ) : isFailed ? (
                  <AlertCircle className="h-6 w-6 text-rose-600" />
                ) : (
                  <Clock className="h-6 w-6 text-amber-600" />
                )}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-xs font-black uppercase tracking-wider">
                    {isCompleted
                      ? 'STATUS: CLEARED / COMPLETED'
                      : isProcessing
                      ? 'STATUS: PROCESSING / IN PROGRESS'
                      : isFailed
                      ? 'STATUS: FAILED / NOT FOUND'
                      : 'STATUS: PENDING NIMC REVIEW'}
                  </span>
                  <span className="text-[10px] font-mono opacity-70">
                    {report.checkedAt || new Date().toLocaleTimeString()}
                  </span>
                </div>
                <p className="text-xs mt-1 leading-relaxed opacity-90 font-medium">
                  {isCompleted
                    ? 'Your enrollment record has been successfully cleared and completed on the NIMC database.'
                    : isProcessing
                    ? 'Your request is currently being processed by NIMC verification officers. Please check back shortly.'
                    : isFailed
                    ? 'No matching enrollment record was found or the request failed. Please check the tracking characters.'
                    : 'Your request is in queue awaiting processing by NIMC verification officers.'}
                </p>
              </div>
            </div>

            {/* Tracking ID & Service Bar */}
            <div className="rounded-xl border border-border bg-muted/40 p-3.5 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground font-semibold uppercase tracking-wider text-[10px]">
                  Tracking ID / Ref
                </span>
                <Badge variant="outline" className="text-[10px] font-bold">
                  {report.serviceType}
                </Badge>
              </div>
              <div className="flex items-center justify-between gap-2 bg-card rounded-lg p-2 border border-border">
                <span className="font-mono font-black text-sm text-foreground tracking-wide select-all">
                  {report.trackingId}
                </span>
                <button
                  type="button"
                  onClick={() => handleCopy(report.trackingId)}
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-[#008751] hover:underline cursor-pointer"
                >
                  {copied ? (
                    <>
                      <Check className="h-3.5 w-3.5" /> Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" /> Copy
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Official Reply Box */}
            <div className="rounded-xl border border-border bg-card p-3.5 space-y-1.5">
              <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider block">
                Official Gateway Message
              </span>
              <p className="text-xs text-foreground font-medium leading-relaxed">
                {(report.reply || 'Request is currently being processed by NIMC verification officers.')
                  .replace(/ageverify(\.com\.ng)?/gi, 'verification gateway')
                  .replace(/age\s*verify/gi, 'verification gateway')}
              </p>
            </div>

            {/* Automatic Refund Banner (if failed & refunded) */}
            {report.refund && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/90 dark:bg-emerald-950/40 dark:border-emerald-800/60 p-3.5 flex items-start gap-3 text-xs">
                <ShieldCheck className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
                <div className="flex-1 min-w-0">
                  <div className="font-bold text-emerald-900 dark:text-emerald-200 flex items-center gap-1.5">
                    <span>Wallet Refund Credited</span>
                    {report.refund.already_refunded && (
                      <span className="text-[10px] font-normal px-1.5 py-0.5 rounded bg-emerald-200/60 text-emerald-800 dark:bg-emerald-900 dark:text-emerald-200">
                        Previously Refunded
                      </span>
                    )}
                  </div>
                  <div className="text-emerald-800 dark:text-emerald-300 mt-0.5 leading-relaxed font-medium">
                    {report.refund.message ||
                      `₦${(report.refund.amount || 0).toLocaleString()} has been automatically refunded to your dashboard wallet.`}
                  </div>
                </div>
              </div>
            )}

            {/* Demographics / Details (if available) */}
            {report.data && (() => {
              const d = report.data!;
              const nameFromReply = report.reply?.match(/Name:\s*([^|]+)/i)?.[1]?.trim() || '';
              const fullName = [d.firstName || d.first_name, d.middleName || d.middle_name, d.lastName || d.last_name].filter(Boolean).join(' ') || d.name || nameFromReply || '';
              const nin = d.idNumber || d.nin || (report.reply?.match(/NIN:\s*([0-9]{11})/i)?.[1]) || '';
              const dob = d.dateOfBirth || d.date_of_birth || d.dob || (report.reply?.match(/DOB:\s*([^\s|]+)/i)?.[1]) || '';
              const gender = d.gender || '';
              const photo = d.photo || d.image || '';
              const parsedTrack = report.reply && report.reply.includes('|') ? report.reply.split('|')[0].trim() : '';
              const trackingId = d.new_tracking_id || (parsedTrack && parsedTrack !== report.trackingId ? parsedTrack : (d.tracking_id || d.trackingId || ''));
              const hasAnyData = !!(fullName || nin || dob || gender || photo || (parsedTrack && parsedTrack !== report.trackingId));
              if (!hasAnyData) return null;
              return (
                <div className="rounded-xl border border-border bg-muted/30 p-3.5 space-y-3 text-xs">
                  <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider block flex items-center gap-1">
                    <User className="h-3.5 w-3.5" /> Verified Demographics
                  </span>
                  <div className="flex gap-3">
                    {photo && (
                      <div className="shrink-0">
                        <img
                          src={photo.startsWith('data:') ? photo : `data:image/jpeg;base64,${photo}`}
                          alt="Citizen Photo"
                          className="h-20 w-16 rounded-lg border border-border object-cover shadow-sm"
                        />
                      </div>
                    )}
                    <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-foreground flex-1">
                      {fullName && (
                        <div className="col-span-2">
                          <span className="text-[10px] text-muted-foreground block">Full Legal Name</span>
                          <strong className="text-sm">{fullName}</strong>
                        </div>
                      )}
                      {nin && (
                        <div>
                          <span className="text-[10px] text-muted-foreground block">NIN Number</span>
                          <strong className="font-mono text-xs">{nin}</strong>
                        </div>
                      )}
                      {trackingId && (
                        <div>
                          <span className="text-[10px] text-muted-foreground block">Tracking ID</span>
                          <strong className="font-mono text-xs">{trackingId}</strong>
                        </div>
                      )}
                      {dob && (
                        <div>
                          <span className="text-[10px] text-muted-foreground block">Date of Birth</span>
                          <strong>{dob}</strong>
                        </div>
                      )}
                      {gender && (
                        <div>
                          <span className="text-[10px] text-muted-foreground block">Gender</span>
                          <strong>{gender}</strong>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* Direct IPE / Special ABIS Action Link */}
            {(() => {
              const replyLow = String(report.reply || '').toLowerCase();
              const statusLow = String(report.status || '').toLowerCase();
              const isAbis = replyLow.includes('abis') || statusLow.includes('abis');
              const isIpe = isAbis || statusLow.includes('ipe') || replyLow.includes('ipe') || replyLow.includes('clearance required');

              if (!isIpe) return null;

              if (isAbis) {
                return (
                  <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3.5 space-y-2.5">
                    <div className="flex items-center gap-2 font-black text-amber-500 text-sm">
                      <Zap className="h-4 w-4" /> Record Ready for ABIS!
                    </div>
                    <p className="text-xs text-amber-800 dark:text-amber-200">
                      This enrollment record is ready for ABIS clearance. It has been automatically routed to the Special IPE Clearance session (Fee: ₦1,000).
                    </p>
                    <Link
                      href={`/ipe/?tracking_id=${encodeURIComponent(report.trackingId)}&session=special&category=READY+FOR+ABIS`}
                      onClick={onClose}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 font-black py-2.5 text-xs uppercase tracking-wider shadow-sm transition-all"
                    >
                      <span>Forward to Special IPE (ABIS)</span>
                      <ArrowRight className="h-4 w-4" />
                    </Link>
                  </div>
                );
              }

              return (
                <div className="rounded-xl border border-blue-500/40 bg-blue-500/10 p-3.5 space-y-2.5">
                  <div className="flex items-center gap-2 font-black text-blue-600 dark:text-blue-400 text-sm">
                    <AlertTriangle className="h-4 w-4" /> IPE Clearance Required
                  </div>
                  <p className="text-xs text-blue-800 dark:text-blue-200">
                    This record requires Standard IPE Clearance to proceed.
                  </p>
                  <Link
                    href={`/ipe/?tracking_id=${encodeURIComponent(report.trackingId)}&session=standard&category=Standard+IPE`}
                    onClick={onClose}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-black py-2.5 text-xs uppercase tracking-wider shadow-sm transition-all"
                  >
                    <span>Forward to IPE Clearance</span>
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </div>
              );
            })()}

            {/* Download Slip (Direct PDF Download - Zero API Fee) */}
            {(isCompleted || downloadUrl || report?.data) && (
              <div className="space-y-2 pt-2 border-t border-border/60">
                <div className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
                  <span>Available Slip (Direct PDF Download):</span>
                </div>
                {(() => {
                  const selectedType = getSelectedSlipType(report);

                  if (selectedType === 'STANDARD') {
                    return (
                      <button
                        type="button"
                        onClick={() => handleModalSlipDownload('STANDARD')}
                        disabled={downloadingType !== null}
                        title="Download Standard Wallet ID-1 Card"
                        className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white py-2.5 px-4 text-xs font-black uppercase tracking-wider shadow-sm transition-all disabled:opacity-75 cursor-pointer"
                      >
                        {downloadingType === 'STANDARD' ? (
                          <>
                            <Loader2 className="h-4 w-4 animate-spin text-white" />
                            <span>DOWNLOADING STANDARD SLIP...</span>
                          </>
                        ) : (
                          <>
                            <Download className="h-4 w-4" />
                            <span>DOWNLOAD STANDARD SLIP</span>
                          </>
                        )}
                      </button>
                    );
                  }

                  if (selectedType === 'REGULAR') {
                    return (
                      <button
                        type="button"
                        onClick={() => handleModalSlipDownload('REGULAR')}
                        disabled={downloadingType !== null}
                        title="Download Official Regular A4 NIMC Enrollment Slip"
                        className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-slate-700 hover:bg-slate-600 text-white py-2.5 px-4 text-xs font-black uppercase tracking-wider shadow-sm transition-all disabled:opacity-75 cursor-pointer"
                      >
                        {downloadingType === 'REGULAR' ? (
                          <>
                            <Loader2 className="h-4 w-4 animate-spin text-white" />
                            <span>DOWNLOADING REGULAR SLIP...</span>
                          </>
                        ) : (
                          <>
                            <Download className="h-4 w-4" />
                            <span>DOWNLOAD REGULAR SLIP</span>
                          </>
                        )}
                      </button>
                    );
                  }

                  // Default: Premium Slip
                  return (
                    <button
                      type="button"
                      onClick={() => handleModalSlipDownload('PREMIUM')}
                      disabled={downloadingType !== null}
                      title="Download High-Resolution Authentic Premium NIN Slip"
                      className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-sky-600 to-blue-700 hover:from-sky-500 hover:to-blue-600 text-white py-2.5 px-4 text-xs font-black uppercase tracking-wider shadow-sm transition-all disabled:opacity-75 cursor-pointer"
                    >
                      {downloadingType === 'PREMIUM' ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin text-white" />
                          <span>DOWNLOADING PREMIUM SLIP...</span>
                        </>
                      ) : (
                        <>
                          <Download className="h-4 w-4" />
                          <span>DOWNLOAD PREMIUM SLIP</span>
                        </>
                      )}
                    </button>
                  );
                })()}
              </div>
            )}

            {/* Actions */}
            <div className="flex items-center justify-between gap-3 pt-2 border-t border-border">
              {onRefresh && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={onRefresh}
                  className="gap-1.5 text-xs font-bold"
                >
                  <RefreshCw className="h-3.5 w-3.5" /> Re-check Gateway
                </Button>
              )}
              <Button
                variant="default"
                size="sm"
                onClick={onClose}
                className="ml-auto text-xs font-bold px-5"
              >
                Close Report
              </Button>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
