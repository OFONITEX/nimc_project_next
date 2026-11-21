const fs = require('fs');

const pageFile = 'components/modules/personalization/PersonalizationPage.tsx';
let pc = fs.readFileSync(pageFile, 'utf8');

// 1. Ensure import of getSelectedSlipType
if (!pc.includes('getSelectedSlipType')) {
  pc = pc.replace(
    "import { generateClientSideSlipPdf, extractCitizenDetails } from '@/lib/clientSlipGenerator';",
    "import { generateClientSideSlipPdf, extractCitizenDetails, getSelectedSlipType } from '@/lib/clientSlipGenerator';"
  );
}

// 2. Update handleDownloadCardSlip
const pcNewDownload = `  const handleDownloadCardSlip = async (type?: 'PREMIUM' | 'STANDARD' | 'REGULAR') => {
    if (!statusResult) return;
    const chosenType = (type || getSelectedSlipType(statusResult)) as 'PREMIUM' | 'STANDARD' | 'REGULAR';
    const tracking = (statusResult.tracking_id || checkTrackingId || 'NIMC').replace(/[^a-zA-Z0-9]/g, '_');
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

// 3. Replace the 3 buttons in JSX with the single button for selectedType
const startGrid = pc.indexOf('<div className="grid grid-cols-1 sm:grid-cols-3 gap-2">');
const endGrid = pc.indexOf('</div>\n                </div>\n              ) : null}');
const endGridCRLF = pc.indexOf('</div>\r\n                </div>\r\n              ) : null}');
const chosenEnd = endGrid !== -1 ? endGrid : endGridCRLF;

const singleButtonMarkup = `<div className="w-full">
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
                    </div>`;

if (startGrid !== -1 && chosenEnd !== -1) {
  pc = pc.substring(0, startGrid) + singleButtonMarkup + pc.substring(chosenEnd);
  console.log('Updated single button in PersonalizationPage.tsx');
}

fs.writeFileSync(pageFile, pc, 'utf8');
console.log('Saved PersonalizationPage.tsx');

