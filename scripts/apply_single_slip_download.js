const fs = require('fs');

// 1. PersonalizationSlipCards.tsx
const slipCardsFile = 'components/modules/personalization/PersonalizationSlipCards.tsx';
let sc = fs.readFileSync(slipCardsFile, 'utf8');

// Update import to include getSelectedSlipType
sc = sc.replace(
  "import { extractCitizenDetails, generateClientSideSlipPdf } from '@/lib/clientSlipGenerator';",
  "import { extractCitizenDetails, generateClientSideSlipPdf, getSelectedSlipType } from '@/lib/clientSlipGenerator';"
);

// Update handleDirectDownload
const scTargetDownload = `  const handleDirectDownload = async (
    row: PersonalizationRecord,
    existingLink: string | null,
    slipType: string
  ) => {`;

const scNewDownload = `  const handleDirectDownload = async (
    row: PersonalizationRecord,
    existingLink: string | null,
    slipType?: string
  ) => {
    const override = realtimeOverrides[row.id] || {};
    const effectiveRow = { ...row, ...override };
    const details = extractCitizenDetails(effectiveRow);
    const tracking = (details.trackingId || 'slip').replace(/[^a-zA-Z0-9]/g, '_');
    const surname = (details.lastName || '').trim().replace(/[^a-zA-Z0-9]/g, '_');
    const firstname = (details.firstName || '').trim().replace(/[^a-zA-Z0-9]/g, '_');
    const namePrefix = [surname, firstname].filter(Boolean).join('_') || 'Citizen';
    const resolvedType = (slipType ? slipType.toUpperCase() : getSelectedSlipType(effectiveRow)) as 'PREMIUM' | 'STANDARD' | 'REGULAR';
    const chosenType = resolvedType === 'REGULAR' ? 'REGULAR' : resolvedType === 'STANDARD' ? 'STANDARD' : 'PREMIUM';
    const fileName = \`\${namePrefix}_\${chosenType}_Slip_\${tracking}.pdf\`;

    setDownloadingIds((prev) => ({ ...prev, [row.id]: chosenType }));

    try {
      // Direct PDF download without opening new tabs
      await generateClientSideSlipPdf({
        citizen: details,
        slipType: chosenType,
        fileName,
        onStatusChange: (status) => {
          setDownloadingIds((prev) => ({ ...prev, [row.id]: status }));
        },
      });

      // Transition status to successful immediately when client-side PDF is rendered
      const successReply =
        effectiveRow.reply && /nin/i.test(effectiveRow.reply)
          ? effectiveRow.reply
          : \`Personalization completed successfully.\${details.nin ? \` NIN: \${details.nin}\` : ''}\`;

      setRealtimeOverrides((prev) => ({
        ...prev,
        [row.id]: {
          status: 'successful',
          reply: successReply,
        },
      }));

      // Persist status update to Supabase verification_history (Rule 2: never update nin column)
      try {
        await supabase
          .from('verification_history')
          .update({
            status: 'successful',
            reply: successReply,
          })
          .eq('id', row.id);
      } catch (dbErr) {
        console.warn('Persist status update error:', dbErr);
      }
    } catch (err: any) {
      console.warn('Direct PDF download error:', err);
      setFeedbackMsg({
        id: row.id,
        msg: 'Slip rendering error: ' + (err.message || 'Please try again.'),
        isError: true,
      });
    } finally {
      setDownloadingIds((prev) => {
        const next = { ...prev };
        delete next[row.id];
        return next;
      });
    }
  };`;

// Replace handleDirectDownload implementation
const hddStart = sc.indexOf('  const handleDirectDownload = async (');
const hddEnd = sc.indexOf('  const handleOpenPrintPreview = (row: PersonalizationRecord) => {');
if (hddStart !== -1 && hddEnd !== -1) {
  sc = sc.substring(0, hddStart) + scNewDownload + '\n\n' + sc.substring(hddEnd);
  console.log('Updated handleDirectDownload in PersonalizationSlipCards.tsx');
}

// Replace buttons block in PersonalizationSlipCards.tsx
const btnBlockStart = sc.indexOf('<div className="flex flex-wrap items-center gap-1.5 sm:gap-2">');
const btnBlockEnd = sc.indexOf(') : (\n                    <button\n                      type="button"\n                      onClick={() => handleCheckStatus');
const btnBlockEndCRLF = sc.indexOf(') : (\r\n                    <button\r\n                      type="button"\r\n                      onClick={() => handleCheckStatus');

const chosenEnd = btnBlockEnd !== -1 ? btnBlockEnd : btnBlockEndCRLF;

const singleButtonBlock = `<div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                      {(() => {
                        const selectedType = getSelectedSlipType(effectiveRow);

                        if (selectedType === 'STANDARD') {
                          return (
                            <button
                              type="button"
                              onClick={() => handleDirectDownload(row, downloadLink, 'STANDARD')}
                              disabled={!!downloadingIds[row.id]}
                              title="Download Standard Wallet ID-1 Card"
                              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-500/50 bg-emerald-600 hover:bg-emerald-500 text-white px-3 sm:px-4 py-2 text-xs font-black uppercase tracking-wider shadow-md shadow-emerald-600/25 transition-all transform active:scale-95 disabled:opacity-70 cursor-pointer"
                            >
                              {downloadingIds[row.id] === 'STANDARD' ? (
                                <>
                                  <Loader2 className="h-3.5 w-3.5 animate-spin text-white" />
                                  <span>DOWNLOADING...</span>
                                </>
                              ) : (
                                <>
                                  <Download className="h-3.5 w-3.5" />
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
                              onClick={() => handleDirectDownload(row, downloadLink, 'REGULAR')}
                              disabled={!!downloadingIds[row.id]}
                              title="Download Official Regular A4 NIMC Enrollment Slip"
                              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-600 bg-slate-700 hover:bg-slate-600 text-white px-3 sm:px-4 py-2 text-xs font-black uppercase tracking-wider shadow-md shadow-slate-700/25 transition-all transform active:scale-95 disabled:opacity-70 cursor-pointer"
                            >
                              {downloadingIds[row.id] === 'REGULAR' ? (
                                <>
                                  <Loader2 className="h-3.5 w-3.5 animate-spin text-white" />
                                  <span>DOWNLOADING...</span>
                                </>
                              ) : (
                                <>
                                  <Download className="h-3.5 w-3.5" />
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
                            onClick={() => handleDirectDownload(row, downloadLink, 'PREMIUM')}
                            disabled={!!downloadingIds[row.id]}
                            title="Download High-Resolution Authentic Premium NIN Slip"
                            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-sky-600 to-blue-700 hover:from-sky-500 hover:to-blue-600 text-white px-3 sm:px-4 py-2 text-xs font-black uppercase tracking-wider shadow-md shadow-sky-500/25 transition-all transform active:scale-95 disabled:opacity-70 cursor-pointer"
                          >
                            {downloadingIds[row.id] === 'PREMIUM' ? (
                              <>
                                <Loader2 className="h-3.5 w-3.5 animate-spin text-white" />
                                <span>DOWNLOADING...</span>
                              </>
                            ) : (
                              <>
                                <Download className="h-3.5 w-3.5" />
                                <span>DOWNLOAD PREMIUM SLIP</span>
                              </>
                            )}
                          </button>
                        );
                      })()}
                    </div>\n                  `;

if (btnBlockStart !== -1 && chosenEnd !== -1) {
  sc = sc.substring(0, btnBlockStart) + singleButtonBlock + sc.substring(chosenEnd);
  console.log('Updated single button block in PersonalizationSlipCards.tsx');
}
fs.writeFileSync(slipCardsFile, sc, 'utf8');

// 2. LiveStatusReportModal.tsx
const modalFile = 'components/ui/molecules/LiveStatusReportModal.tsx';
let mc = fs.readFileSync(modalFile, 'utf8');

mc = mc.replace(
  "import { generateClientSideSlipPdf, extractCitizenDetails } from '@/lib/clientSlipGenerator';",
  "import { generateClientSideSlipPdf, extractCitizenDetails, getSelectedSlipType } from '@/lib/clientSlipGenerator';"
);

const mcNewDownload = `  const handleModalSlipDownload = async (slipType?: 'PREMIUM' | 'STANDARD' | 'REGULAR') => {
    if (!report) return;
    const chosenType = (slipType || getSelectedSlipType(report)) as 'PREMIUM' | 'STANDARD' | 'REGULAR';
    setDownloadingType(chosenType);
    const tracking = (report.trackingId || report.reference || 'slip').replace(/[^a-zA-Z0-9]/g, '_');
    const cData = report.data || {};
    const details = extractCitizenDetails({ ...report, ...cData, tracking_id: tracking });
    const surname = (details.lastName || '').trim().replace(/[^a-zA-Z0-9]/g, '_');
    const firstname = (details.firstName || '').trim().replace(/[^a-zA-Z0-9]/g, '_');
    const namePrefix = [surname, firstname].filter(Boolean).join('_') || 'Citizen';
    const fName = \`\${namePrefix}_\${chosenType}_Slip_\${tracking}.pdf\`;

    try {
      await generateClientSideSlipPdf({
        citizen: details,
        slipType: chosenType,
        fileName: fName,
      });
    } catch (e: any) {
      console.warn('Modal slip download failed:', e);
    } finally {
      setDownloadingType(null);
    }
  };`;

const mcHddStart = mc.indexOf('  const handleModalSlipDownload = async (');
const mcHddEnd = mc.indexOf('  if (!isOpen) return null;');
if (mcHddStart !== -1 && mcHddEnd !== -1) {
  mc = mc.substring(0, mcHddStart) + mcNewDownload + '\n\n' + mc.substring(mcHddEnd);
  console.log('Updated handleModalSlipDownload in LiveStatusReportModal.tsx');
}

// In LiveStatusReportModal, replace the 3 buttons block with single button matching selectedType
const mcButtonsStart = mc.indexOf('{/* 3 Client-Side Slips:');
const mcButtonsEnd = mc.indexOf('{/* Actions */}');
if (mcButtonsStart !== -1 && mcButtonsEnd !== -1) {
  const mcSingleButton = `{/* Download Slip (Direct PDF Download - Zero API Fee) */}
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
            )}\n\n            `;
  mc = mc.substring(0, mcButtonsStart) + mcSingleButton + mc.substring(mcButtonsEnd);
  console.log('Updated modal buttons in LiveStatusReportModal.tsx');
}
fs.writeFileSync(modalFile, mc, 'utf8');

// 3. PersonalizationPage.tsx
const pageFile = 'components/modules/personalization/PersonalizationPage.tsx';
let pc = fs.readFileSync(pageFile, 'utf8');

pc = pc.replace(
  "import { generateClientSideSlipPdf, extractCitizenDetails } from '@/lib/clientSlipGenerator';",
  "import { generateClientSideSlipPdf, extractCitizenDetails, getSelectedSlipType } from '@/lib/clientSlipGenerator';"
);

const pcNewDownload = `  const handleDownloadCardSlip = async (type?: 'PREMIUM' | 'STANDARD' | 'REGULAR') => {
    if (!statusResult) return;
    const chosenType = (type || getSelectedSlipType(statusResult)) as 'PREMIUM' | 'STANDARD' | 'REGULAR';
    const tracking = (statusResult.tracking_id || 'NIMC').replace(/[^a-zA-Z0-9]/g, '_');
    const cData = statusResult.citizen_data || {};
    const details = extractCitizenDetails({ ...statusResult, ...cData, tracking_id: tracking });
    const surname = (details.lastName || '').trim().replace(/[^a-zA-Z0-9]/g, '_');
    const firstname = (details.firstName || '').trim().replace(/[^a-zA-Z0-9]/g, '_');
    const namePrefix = [surname, firstname].filter(Boolean).join('_') || 'Citizen';
    const fName = \`\${namePrefix}_\${chosenType}_Slip_\${tracking}.pdf\`;

    setDownloadingCardType(chosenType);
    try {
      await generateClientSideSlipPdf({
        citizen: details,
        slipType: chosenType,
        fileName: fName,
      });
    } catch (e: any) {
      console.warn('Direct slip download failed:', e);
    } finally {
      setDownloadingCardType(null);
    }
  };`;

const pcHddStart = pc.indexOf('  const handleDownloadCardSlip = async (');
const pcHddEnd = pc.indexOf('  const handleDirectCheckClick = (row: PersonalizationHistoryItem) => {');
if (pcHddStart !== -1 && pcHddEnd !== -1) {
  pc = pc.substring(0, pcHddStart) + pcNewDownload + '\n\n' + pc.substring(pcHddEnd);
  console.log('Updated handleDownloadCardSlip in PersonalizationPage.tsx');
}

// In PersonalizationPage, replace the statusResult buttons with single button
const pcBtnsStart = pc.indexOf('{/* 3 Client-Side Slips:');
const pcBtnsEnd = pc.indexOf('{/* Provider Message & Details Accordion */}');
if (pcBtnsStart !== -1 && pcBtnsEnd !== -1) {
  const pcSingleButton = `{/* Direct PDF Download Button */}
                    <div className="pt-2">
                      {(() => {
                        const selectedType = getSelectedSlipType(statusResult);

                        if (selectedType === 'STANDARD') {
                          return (
                            <button
                              type="button"
                              onClick={() => handleDownloadCardSlip('STANDARD')}
                              disabled={downloadingCardType !== null}
                              title="Download Standard Wallet ID-1 Card"
                              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white px-4 py-2.5 text-xs font-black uppercase tracking-wider shadow-sm transition-all disabled:opacity-75 cursor-pointer"
                            >
                              {downloadingCardType === 'STANDARD' ? (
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
                              onClick={() => handleDownloadCardSlip('REGULAR')}
                              disabled={downloadingCardType !== null}
                              title="Download Official Regular A4 NIMC Enrollment Slip"
                              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-slate-700 hover:bg-slate-600 text-white px-4 py-2.5 text-xs font-black uppercase tracking-wider shadow-sm transition-all disabled:opacity-75 cursor-pointer"
                            >
                              {downloadingCardType === 'REGULAR' ? (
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
                            onClick={() => handleDownloadCardSlip('PREMIUM')}
                            disabled={downloadingCardType !== null}
                            title="Download High-Resolution Authentic Premium NIN Slip"
                            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-sky-600 to-blue-700 hover:from-sky-500 hover:to-blue-600 text-white px-4 py-2.5 text-xs font-black uppercase tracking-wider shadow-sm transition-all disabled:opacity-75 cursor-pointer"
                          >
                            {downloadingCardType === 'PREMIUM' ? (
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
                    </div>\n\n                    `;
  pc = pc.substring(0, pcBtnsStart) + pcSingleButton + pc.substring(pcBtnsEnd);
  console.log('Updated statusResult single button in PersonalizationPage.tsx');
}
fs.writeFileSync(pageFile, pc, 'utf8');

console.log('All files successfully updated!');

