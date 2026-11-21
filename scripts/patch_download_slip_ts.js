const fs = require('fs');
const file = 'lib/downloadSlipPdf.ts';
let content = fs.readFileSync(file, 'utf8');

const target = `  const tryClientSideFallback = async (reason?: string) => {
    if (citizenData) {
      onStatusChange?.('Generating vector slip...');
      try {
        const { generateClientSideSlipPdf, extractCitizenDetails } = await import('@/lib/clientSlipGenerator');
        const details = extractCitizenDetails(citizenData);
        return await generateClientSideSlipPdf({
          citizen: details,
          slipType: slipType || (details.serviceType?.includes('regular') ? 'REGULAR' : 'PREMIUM'),
          fileName: safeFileName,
          onStatusChange,
        });
      } catch (genErr) {
        console.warn('Client-side slip generator fallback error:', genErr);
      }
    }
    return false;
  };`;

const replacement = `  const tryClientSideFallback = async (reason?: string): Promise<boolean> => {
    if (citizenData) {
      onStatusChange?.('Generating vector slip...');
      try {
        const { generateClientSideSlipPdf, extractCitizenDetails } = await import('@/lib/clientSlipGenerator');
        const details = extractCitizenDetails(citizenData);
        await generateClientSideSlipPdf({
          citizen: details,
          slipType: slipType || (details.serviceType?.includes('regular') ? 'REGULAR' : 'PREMIUM'),
          fileName: safeFileName,
          onStatusChange,
        });
        return true;
      } catch (genErr) {
        console.warn('Client-side slip generator fallback error:', genErr);
      }
    }
    return false;
  };`;

const isCRLF = content.includes('\r\n');
const normContent = content.replace(/\r\n/g, '\n');
const normTarget = target.replace(/\r\n/g, '\n');
const normReplacement = replacement.replace(/\r\n/g, '\n');

if (normContent.includes(normTarget)) {
  const updated = normContent.replace(normTarget, normReplacement);
  fs.writeFileSync(file, isCRLF ? updated.replace(/\n/g, '\r\n') : updated, 'utf8');
  console.log('Successfully updated tryClientSideFallback in lib/downloadSlipPdf.ts');
} else {
  console.log('Target not found in lib/downloadSlipPdf.ts');
}

