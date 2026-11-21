/**
 * lib/downloadSlipPdf.ts
 * Reliable client-side PDF slip downloader.
 * Fetches upstream HTML/PDF templates, mounts and pre-renders all high-resolution graphics,
 * and triggers a direct native download to the user's device (phone/desktop)
 * WITHOUT leaving the page or opening an unwanted new tab.
 */

export interface DownloadSlipOptions {
  downloadUrl?: string;
  fileName: string;
  trackingId?: string;
  citizenData?: any;
  slipType?: 'PREMIUM' | 'REGULAR' | 'STANDARD';
  onStatusChange?: (statusText: string) => void;
}

export async function loadHtml2PdfLibrary(): Promise<any> {
  if (typeof window === 'undefined') return null;
  if ((window as any).html2pdf) {
    return (window as any).html2pdf;
  }

  return new Promise((resolve, reject) => {
    const existing = document.querySelector('script[src*="html2pdf"]');
    if (existing) {
      existing.addEventListener('load', () => resolve((window as any).html2pdf));
      existing.addEventListener('error', () => reject(new Error('Failed to load html2pdf script')));
      if ((window as any).html2pdf) resolve((window as any).html2pdf);
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.10.1/html2pdf.bundle.min.js';
    script.async = true;
    script.onload = () => {
      if ((window as any).html2pdf) {
        resolve((window as any).html2pdf);
      } else {
        reject(new Error('html2pdf loaded but not attached to window'));
      }
    };
    script.onerror = () => reject(new Error('Network error loading html2pdf library'));
    document.head.appendChild(script);
  });
}

/**
 * Triggers a native device download from a Blob
 */
export function triggerBlobDownload(blob: Blob, fileName: string) {
  const blobUrl = window.URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = blobUrl;
  a.download = fileName;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => {
    try {
      window.URL.revokeObjectURL(blobUrl);
    } catch (e) {}
  }, 15000);
}

/**
 * Main Direct PDF Download Handler
 */
export async function downloadSlipDirectly({
  downloadUrl,
  fileName,
  trackingId,
  citizenData,
  slipType = 'PREMIUM',
  onStatusChange,
}: DownloadSlipOptions): Promise<boolean> {
  if (typeof window === 'undefined') {
    return false;
  }

  const safeFileName = fileName.endsWith('.pdf') ? fileName : `${fileName}.pdf`;

  // Fallback generator helper
  const tryClientSideFallback = async (reason?: string): Promise<boolean> => {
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
  };

  // If no download URL provided, immediately generate authentic vector slip
  if (!downloadUrl) {
    return await tryClientSideFallback('No download URL provided');
  }

  try {
    onStatusChange?.('Fetching official slip...');

    // 1. Fetch the slip resource from proxy endpoint
    let response: Response | null = null;
    try {
      response = await fetch(downloadUrl);
    } catch (fetchErr) {
      console.warn('Failed to fetch downloadUrl:', fetchErr);
    }

    // If link has expired (410) or fetch failed, fallback to client-side vector slip immediately
    if (!response || response.status === 410 || !response.ok) {
      if (citizenData) {
        return await tryClientSideFallback('Upstream returned HTTP ' + (response?.status || 'error'));
      }
      throw new Error(`Gateway returned HTTP ${response?.status || '500'}`);
    }

    const contentType = (response.headers.get('content-type') || '').toLowerCase();

    // 2. Case A: Upstream returned an authentic binary PDF file
    if (contentType.includes('application/pdf')) {
      onStatusChange?.('Downloading PDF...');
      const pdfBlob = await response.blob();
      triggerBlobDownload(pdfBlob, safeFileName);
      return true;
    }

    // 3. Case B: Upstream returned an HTML template (AgeVerify exact download_personalization_slip.php)
    const rawHtml = await response.text();

    // If raw response indicates token expiry or error JSON
    if (
      rawHtml.includes('"expired":true') ||
      rawHtml.includes('Download token expired') ||
      rawHtml.includes('"success":false')
    ) {
      if (citizenData) {
        return await tryClientSideFallback('Download token expired');
      }
    }

    const isHtml =
      contentType.includes('text/html') ||
      rawHtml.trim().startsWith('<!') ||
      rawHtml.trim().startsWith('<html') ||
      rawHtml.includes('pdf-wrapper');

    if (!isHtml) {
      const fallbackBlob = new Blob([rawHtml], { type: 'application/pdf' });
      triggerBlobDownload(fallbackBlob, safeFileName);
      return true;
    }

    onStatusChange?.('Loading converter engine...');
    const html2pdf = await loadHtml2PdfLibrary();
    if (!html2pdf) {
      if (citizenData) {
        return await tryClientSideFallback('html2pdf not available');
      }
      throw new Error('PDF conversion engine could not be initialized');
    }

    onStatusChange?.('Preparing official slip...');

    // Parse the HTML document
    const parser = new DOMParser();
    const doc = parser.parseFromString(rawHtml, 'text/html');

    const wrapper =
      doc.getElementById('pdf-wrapper') ||
      doc.querySelector('.slip-container') ||
      doc.body;

    if (!wrapper) {
      if (citizenData) {
        return await tryClientSideFallback('No pdf-wrapper in HTML');
      }
      throw new Error('Slip template wrapper not found in document');
    }

    // Format any 11-digit numbers marked with #formatted-text (NIN spacing: 4 3 4)
    wrapper.querySelectorAll('#formatted-text').forEach((el) => {
      const text = el.textContent?.trim() || '';
      const digits = text.replace(/\D/g, '');
      if (digits.length === 11 && !text.includes(' ')) {
        el.textContent = digits.replace(/(\d{4})(\d{3})(\d{4})/, '$1 $2 $3');
      }
    });

    // Create a temporary off-screen container for rendering
    const renderContainer = document.createElement('div');
    renderContainer.id = 'mnv-slip-render-mount-' + Date.now();
    renderContainer.style.position = 'fixed';
    renderContainer.style.left = '-9999px';
    renderContainer.style.top = '0';
    renderContainer.style.width = '210mm';
    renderContainer.style.backgroundColor = '#ffffff';
    renderContainer.style.zIndex = '-9999';
    renderContainer.style.pointerEvents = 'none';

    // Copy all CSS stylesheets and style blocks
    doc.querySelectorAll('style, link[rel="stylesheet"]').forEach((styleEl) => {
      renderContainer.appendChild(styleEl.cloneNode(true));
    });

    // Clone the slip element
    const clonedWrapper = wrapper.cloneNode(true) as HTMLElement;
    renderContainer.appendChild(clonedWrapper);
    document.body.appendChild(renderContainer);

    // Wait for all images (background, photo, barcode) to fully load
    onStatusChange?.('Rendering graphics...');
    const images = Array.from(renderContainer.querySelectorAll('img'));
    await Promise.all(
      images.map((img) => {
        if (img.complete && img.naturalHeight !== 0) {
          return Promise.resolve();
        }
        return new Promise<void>((resolve) => {
          img.onload = () => resolve();
          img.onerror = () => resolve();
          setTimeout(() => resolve(), 5000); // 5s timeout safeguard per image
        });
      })
    );

    // Small delay to ensure browser layout & font metrics settle
    await new Promise((r) => setTimeout(r, 120));

    onStatusChange?.('Compiling PDF...');

    const widthMm = (clonedWrapper.offsetWidth * 25.4) / 96 || 210;
    const heightMm = (clonedWrapper.offsetHeight * 25.4) / 96 || 297;

    const opt = {
      margin: 0,
      filename: safeFileName,
      image: { type: 'jpeg', quality: 0.98 },
      html2canvas: {
        scale: 2.5,
        useCORS: true,
        allowTaint: true,
        backgroundColor: '#ffffff',
        height: clonedWrapper.scrollHeight || undefined,
        windowHeight: clonedWrapper.scrollHeight || undefined,
        scrollX: 0,
        scrollY: 0,
      },
      jsPDF: {
        unit: 'mm',
        format: [widthMm, heightMm],
        orientation: 'portrait',
      },
      pagebreak: { mode: ['css'] },
    };

    try {
      // Race html2pdf execution with a 10s timeout to guarantee it never hangs
      const pdfBlob = await Promise.race([
        html2pdf().from(clonedWrapper).set(opt).outputPdf('blob'),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error('html2pdf output timeout (10s)')), 10000)
        ),
      ]);

      triggerBlobDownload(pdfBlob, safeFileName);
    } catch (outputErr) {
      console.warn('outputPdf blob failed or timed out, trying save():', outputErr);
      try {
        await html2pdf().from(clonedWrapper).set(opt).save();
      } catch (saveErr) {
        if (citizenData) {
          return await tryClientSideFallback('html2pdf save failed');
        }
      }
    } finally {
      // Clean up DOM node
      if (renderContainer.parentNode) {
        renderContainer.parentNode.removeChild(renderContainer);
      }
    }

    return true;
  } catch (err) {
    console.warn('Direct PDF download error:', err);
    if (citizenData) {
      return await tryClientSideFallback('Catch block reached');
    }
    if (downloadUrl && !downloadUrl.includes('expired')) {
      window.open(downloadUrl, '_blank', 'noopener,noreferrer');
    }
    return false;
  }
}
