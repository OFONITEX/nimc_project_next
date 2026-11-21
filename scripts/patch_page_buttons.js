const fs = require('fs');

const pageFile = 'components/modules/personalization/PersonalizationPage.tsx';
let pc = fs.readFileSync(pageFile, 'utf8');

const sIdx = pc.indexOf('{(statusResult.download_url || isCompleted) ? (');
const eIdx = pc.indexOf(') : (\n                !isCompleted && (');
const eIdxCRLF = pc.indexOf(') : (\r\n                !isCompleted && (');
const chosenE = eIdx !== -1 ? eIdx : eIdxCRLF;

console.log('sIdx:', sIdx, 'chosenE:', chosenE);

const replacement = `{(statusResult.download_url || isCompleted) ? (
                <div className="space-y-2 pt-2 border-t border-border/60">
                  <div className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
                    <span>Available Slip (Direct PDF Download):</span>
                  </div>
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
                </div>
              `;

if (sIdx !== -1 && chosenE !== -1) {
  pc = pc.substring(0, sIdx) + replacement + pc.substring(chosenE);
  fs.writeFileSync(pageFile, pc, 'utf8');
  console.log('Successfully replaced in PersonalizationPage.tsx!');
} else {
  console.log('Indices not found');
}

