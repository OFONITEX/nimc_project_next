const fs = require('fs');

// 1. Update LiveStatusReportModal.tsx
const modalFile = 'components/ui/molecules/LiveStatusReportModal.tsx';
let modalContent = fs.readFileSync(modalFile, 'utf8');

const modalSearch = `    try {
      await generateClientSideSlipPdf({
        citizen: details,
        slipType,
        fileName: fName,
      });`;

const modalReplace = `    try {
      const rawDl =
        report.downloadUrl ||
        report.data?.download_url ||
        report.data?.pdf_url ||
        report.data?.slip_url;

      let usedUpstream = false;
      if (rawDl && typeof rawDl === 'string' && !rawDl.includes('demo=1')) {
        try {
          const targetUrl = rawDl.startsWith('/api/download-pdf')
            ? \`\${rawDl}&slip_type=\${slipType.toLowerCase()}&filename=\${encodeURIComponent(fName)}\`
            : \`/api/download-pdf?url=\${encodeURIComponent(rawDl)}&slip_type=\${slipType.toLowerCase()}&filename=\${encodeURIComponent(fName)}\`;
          const win = window.open(targetUrl, '_blank', 'noopener,noreferrer');
          if (win) {
            usedUpstream = true;
          }
        } catch (e) {
          console.warn('Modal upstream window open error, falling back to local render:', e);
        }
      }

      if (!usedUpstream) {
        await generateClientSideSlipPdf({
          citizen: details,
          slipType,
          fileName: fName,
        });
      }`;

if (modalContent.replace(/\r\n/g, '\n').includes(modalSearch.replace(/\r\n/g, '\n'))) {
  // Normalize line endings for replacement
  const isCRLF = modalContent.includes('\r\n');
  const normalizedSearch = modalSearch.replace(/\r\n/g, '\n');
  const normalizedReplace = modalReplace.replace(/\r\n/g, '\n');
  const updated = modalContent.replace(/\r\n/g, '\n').replace(normalizedSearch, normalizedReplace);
  fs.writeFileSync(modalFile, isCRLF ? updated.replace(/\n/g, '\r\n') : updated, 'utf8');
  console.log('Successfully patched LiveStatusReportModal.tsx!');
} else {
  console.log('Could not match target in LiveStatusReportModal.tsx');
}

// 2. Update PersonalizationPage.tsx
const pageFile = 'components/modules/personalization/PersonalizationPage.tsx';
let pageContent = fs.readFileSync(pageFile, 'utf8');

const pageSearch = `    try {
      await generateClientSideSlipPdf({
        citizen: details,
        slipType: type,
        fileName: fName,
      });`;

const pageReplace = `    try {
      const rawDl = statusResult.download_url;
      let usedUpstream = false;
      if (rawDl && typeof rawDl === 'string' && !rawDl.includes('demo=1')) {
        try {
          const targetUrl = rawDl.startsWith('/api/download-pdf')
            ? \`\${rawDl}&slip_type=\${type.toLowerCase()}&filename=\${encodeURIComponent(fName)}\`
            : \`/api/download-pdf?url=\${encodeURIComponent(rawDl)}&slip_type=\${type.toLowerCase()}&filename=\${encodeURIComponent(fName)}\`;
          const win = window.open(targetUrl, '_blank', 'noopener,noreferrer');
          if (win) {
            usedUpstream = true;
          }
        } catch (e) {
          console.warn('Personalization page upstream open error:', e);
        }
      }

      if (!usedUpstream) {
        await generateClientSideSlipPdf({
          citizen: details,
          slipType: type,
          fileName: fName,
        });
      }`;

if (pageContent.replace(/\r\n/g, '\n').includes(pageSearch.replace(/\r\n/g, '\n'))) {
  const isCRLF = pageContent.includes('\r\n');
  const normalizedSearch = pageSearch.replace(/\r\n/g, '\n');
  const normalizedReplace = pageReplace.replace(/\r\n/g, '\n');
  const updated = pageContent.replace(/\r\n/g, '\n').replace(normalizedSearch, normalizedReplace);
  fs.writeFileSync(pageFile, isCRLF ? updated.replace(/\n/g, '\r\n') : updated, 'utf8');
  console.log('Successfully patched PersonalizationPage.tsx!');
} else {
  console.log('Could not match target in PersonalizationPage.tsx');
}

