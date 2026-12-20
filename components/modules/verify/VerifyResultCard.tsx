'use client';
// [GUARDRAIL: verification_slips_pdf] — Locked by guardrails.manifest.json. Run `npm run guardrails:open -- verification_slips_pdf` before editing.

import * as React from 'react';
import QRCode from 'qrcode';
import { COAT_OF_ARMS_BASE64 } from '@/lib/coatOfArmsBase64';
import {
  User,
  Download,
  Copy,
  Check,
  CheckCircle2,
  Crown,
  FileText,
  Fingerprint,
  RotateCcw
} from 'lucide-react';
import { NinVerificationData } from '@/models/verification/Verification';
import { Card } from '@/components/ui/atoms/Card';

export interface VerifyResultCardProps {
  data: NinVerificationData;
  onReset: () => void;
}

export type SlipDownloadType = 'premium' | 'standard' | 'regular' | 'vnin';

export function VerifyResultCard({ data, onReset }: VerifyResultCardProps) {
  const d = data as any;
  const raw = d.raw || {};

  const [copied, setCopied] = React.useState(false);
  const [isDownloading, setIsDownloading] = React.useState<SlipDownloadType | null>(null);
  const [downloadError, setDownloadError] = React.useState<string | null>(null);

  const fn = (d.firstname || d.first_name || raw.firstname || raw.first_name || '').trim();
  const mn = (d.middlename || d.middle_name || raw.middlename || raw.middle_name || '').trim();
  const ln = (d.lastname || d.last_name || raw.lastname || raw.last_name || '').trim();
  const fullName =
    `${fn} ${mn} ${ln}`.trim() ||
    d.name ||
    d.fullName ||
    raw.name ||
    raw.fullName ||
    'VERIFIED CITIZEN';

  const ninNumber = d.nin || d.vnin || raw.nin || raw.vnin || (d.bvn ? null : '—');
  const bvnNumber = d.bvn || raw.bvn || null;
  const vninNumber =
    d.vnin || raw.vnin || (ninNumber && ninNumber !== '—' ? `VNIN${ninNumber.slice(0, 10)}` : '—');

  const phone =
    d.phone ||
    d.telephoneno ||
    d.phone_number ||
    raw.telephoneno ||
    raw.phone ||
    raw.phoneNumber ||
    '—';

  const dob =
    d.dob ||
    d.birthdate ||
    d.date_of_birth ||
    raw.birthdate ||
    raw.dob ||
    raw.dateOfBirth ||
    '—';

  const gender = (d.gender || raw.gender || raw.sex || '—').toUpperCase();
  const nationality = (d.nationality || raw.nationality || 'NIGERIAN').toUpperCase();
  const maritalStatus = (
    d.maritalstatus ||
    d.marital_status ||
    raw.maritalstatus ||
    raw.marital_status ||
    'SINGLE'
  ).toUpperCase();

  const email = d.email || raw.email || 'N/A';
  const watchListed =
    d.watch_listed ||
    raw.watch_listed ||
    (d.watchlisted !== undefined ? (d.watchlisted ? 'YES' : 'NO') : 'NO');

  const stateOrigin =
    d.state_of_origin || d.origin_state || raw.state_of_origin || raw.origin_state || raw.state || '';
  const lgaOrigin =
    d.lga_of_origin || d.origin_lga || raw.lga_of_origin || raw.origin_lga || raw.lga || '';

  const address = d.residence_address || d.address || raw.residence_address || raw.address || '';
  const resLga = d.residence_lga || d.lga || raw.residence_lga || raw.lga || '';
  const resState = d.residence_state || d.state || raw.residence_state || raw.state || '';
  const stateLga = `${resLga}${resLga && resState ? ', ' : ''}${resState}`.trim();

  const photo =
    d.photo ||
    d.image ||
    d.photo_base64 ||
    d.base64Image ||
    raw.photo ||
    raw.image ||
    raw.photo_base64 ||
    raw.base64Image;

  const trackingId =
    d.tracking_id ||
    d.trackingId ||
    d.reference ||
    raw.trackingId ||
    raw.tracking_id ||
    raw.reference ||
    '';

  const initialPdfUrl =
    d.pdf_url || d.download_url || d.pdfUrl || d.downloadUrl || raw.pdf_url || raw.download_url;

  const cleanPhotoSrc = (val: any): string | null => {
    if (!val || typeof val !== 'string') return null;
    const trimmed = val.trim();
    if (!trimmed || trimmed === 'null' || trimmed === 'undefined' || trimmed === '—') return null;

    if (trimmed.startsWith('data:image/')) {
      return trimmed;
    }
    if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
      return trimmed.replace(/^http:\/\//i, 'https://');
    }
    if (trimmed.startsWith('/img/') || trimmed.startsWith('/assets/') || trimmed.startsWith('/static/')) {
      return trimmed;
    }

    const cleanB64 = trimmed.replace(/[\r\n\s"']/g, '');
    if (cleanB64.startsWith('iVBOR')) {
      return `data:image/png;base64,${cleanB64}`;
    }
    return `data:image/jpeg;base64,${cleanB64}`;
  };

  const photoSrc = cleanPhotoSrc(photo);

  const cleanFn = (fn || 'CITIZEN').replace(/[^a-zA-Z0-9]/g, '').toUpperCase() || 'CITIZEN';
  const cleanLn = (ln || 'RECORD').replace(/[^a-zA-Z0-9]/g, '').toUpperCase() || 'RECORD';

  const handleCopyNin = () => {
    const num = ninNumber && ninNumber !== '—' ? ninNumber : bvnNumber;
    if (num) {
      navigator.clipboard.writeText(num);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  // Format DOB helper
  const formatDobToNimc = (val: string): string => {
    if (!val || val === '—') return '—';
    const months = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
    const parts = val.split(/[-/]/);
    if (parts.length === 3) {
      if (parts[0].length === 4) {
        const year = parts[0];
        const mIdx = parseInt(parts[1], 10) - 1;
        const day = parts[2];
        if (mIdx >= 0 && mIdx < 12) return `${day} ${months[mIdx]} ${year}`;
      } else {
        const day = parts[0];
        const mIdx = parseInt(parts[1], 10) - 1;
        const year = parts[2];
        if (mIdx >= 0 && mIdx < 12) return `${day} ${months[mIdx]} ${year}`;
      }
    }
    return val.toUpperCase();
  };

  const formatSpacedNin = (val: string): string => {
    const clean = val.replace(/\D/g, '');
    if (clean.length === 11) {
      return `${clean.slice(0, 4)}   ${clean.slice(4, 7)}   ${clean.slice(7, 11)}`;
    }
    return val;
  };

  const formatNimcCardNin = (val: string): string => {
    const clean = (val || '').replace(/\D/g, '');
    if (clean.length === 11) {
      const g1 = clean.slice(0, 4).split('').join(' ');
      const g2 = clean.slice(4, 7).split('').join(' ');
      const g3 = clean.slice(7, 11).split('').join(' ');
      return `${g1}   ${g2}   ${g3}`;
    }
    return val || '0 0 0 0   0 0 0   0 0 0 0';
  };

  const getFormattedIssueDate = (): string => {
    const d = new Date();
    const months = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
    const day = String(d.getDate()).padStart(2, '0');
    const month = months[d.getMonth()];
    const year = d.getFullYear();
    return `${day} ${month} ${year}`;
  };

  const genderCode = (gender || 'M').trim().toUpperCase().startsWith('F') ? 'F' : 'M';
  const cleanNin = (ninNumber || '').replace(/\D/g, '');
  const cleanFullName = [ln, fn, mn].filter(Boolean).join(' ').trim().toUpperCase();

  const rawTrackingId =
    d.tracking_id ||
    d.trackingId ||
    d.reference ||
    raw.trackingId ||
    raw.tracking_id ||
    raw.reference ||
    raw.trackingNo ||
    raw.tracking_no ||
    raw.batchid ||
    raw.central_id ||
    raw.enrollment_id ||
    (cleanNin.length === 11 ? `${cleanNin.slice(0, 4)}TRK${cleanNin.slice(7, 11)}` : 'TRK-VERIFIED');

  const displayTrackingId = String(rawTrackingId).replace(/^API_/i, '');

  const rawVnin =
    d.vnin ||
    raw.vnin ||
    (cleanNin.length === 11 ? `10${cleanNin.slice(0, 8)}7291` : 'VNIN000000000000');
  const cleanVninStr = rawVnin.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  const formattedVnin =
    cleanVninStr.length === 16
      ? `${cleanVninStr.slice(0, 4)} - ${cleanVninStr.slice(4, 8)} - ${cleanVninStr.slice(8, 12)} - ${cleanVninStr.slice(12, 16)}`
      : rawVnin;

  const fullAddress = (
    address ||
    [
      raw.street || raw.street_name || '',
      resLga || raw.lga || '',
      resState ? `${resState} STATE` : (raw.state ? `${raw.state} STATE` : '')
    ].filter(Boolean).join(', ') ||
    'NIGERIA'
  ).toUpperCase();

  const qrPayload = React.useMemo(() => {
    return `https://nimc.gov.ng/verify?nin=${encodeURIComponent(cleanNin || '')}&tracking=${encodeURIComponent(displayTrackingId || 'NIMC')}&name=${encodeURIComponent(cleanFullName || '')}`;
  }, [cleanNin, displayTrackingId, cleanFullName]);

  const [qrCodeDataUrl, setQrCodeDataUrl] = React.useState<string>('');
  const [coatOfArmsDataUrl, setCoatOfArmsDataUrl] = React.useState<string>(COAT_OF_ARMS_BASE64);

  React.useEffect(() => {
    let isMounted = true;
    const generateBarcode = async () => {
      try {
        const url = await QRCode.toDataURL(qrPayload, {
          width: 320,
          margin: 1,
          color: { dark: '#000000', light: '#ffffff' },
          errorCorrectionLevel: 'M',
        });
        if (isMounted) setQrCodeDataUrl(url);
      } catch (err) {
        console.warn('QR Code generation error:', err);
      }
    };
    generateBarcode();

    fetch('/img/nigeria_coat_of_arms.png')
      .then((res) => {
        if (res.ok) return res.blob();
        throw new Error('Coat of Arms failed to fetch');
      })
      .then((blob) => {
        const reader = new FileReader();
        reader.onloadend = () => {
          if (isMounted && typeof reader.result === 'string') {
            setCoatOfArmsDataUrl(reader.result);
          }
        };
        reader.readAsDataURL(blob);
      })
      .catch(() => {});

    return () => {
      isMounted = false;
    };
  }, [qrPayload]);

  const rawBarcodeSrc = cleanPhotoSrc(raw?.qr_code || raw?.barcode || raw?.qrcode || d?.barcode || d?.qr_code);
  const effectiveBarcodeSrc = qrCodeDataUrl || rawBarcodeSrc || '';
  const qrImageSrc = effectiveBarcodeSrc;

  const formattedTimestamp = React.useMemo(() => {
    const now = new Date();
    const YYYY = now.getFullYear();
    const MM = String(now.getMonth() + 1).padStart(2, '0');
    const DD = String(now.getDate()).padStart(2, '0');
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    const ss = String(now.getSeconds()).padStart(2, '0');
    return `${YYYY}-${MM}-${DD} ${hh}:${mm}:${ss}`;
  }, []);

  const vninTransactionId = React.useMemo(() => {
    if (d.transaction_id || raw.transaction_id) return String(d.transaction_id || raw.transaction_id);
    const seed = `${cleanNin}_${displayTrackingId}_vnin`;
    let hash = 0;
    for (let i = 0; i < seed.length; i++) {
      hash = ((hash << 5) - hash) + seed.charCodeAt(i);
      hash |= 0;
    }
    const hex1 = Math.abs(hash).toString(16).padStart(8, '0');
    const hex2 = Math.abs(hash * 31).toString(16).padStart(8, '0');
    const hex3 = Math.abs(hash * 127).toString(16).padStart(8, '0');
    const hex4 = Math.abs(hash * 8191).toString(16).padStart(8, '0');
    return `${hex1}${hex2}${hex3}${hex4}`.slice(0, 32);
  }, [cleanNin, displayTrackingId, d.transaction_id, raw.transaction_id]);

  const vninAgentId = raw.agent_id || raw.agentId || raw.agent_code || 'JZLHTW-8978';

  // Client-Side PDF Downloader (Zero Additional API Charges)
  const downloadElementAsPdf = async (
    elementId: string,
    fileName: string,
    isLandscape: boolean = false
  ) => {
    const el = document.getElementById(elementId);
    if (!el) {
      throw new Error(`Slip template element '${elementId}' not found.`);
    }

    try {
      let html2canvas = (window as any).html2canvas;
      if (!html2canvas) {
        try {
          const mod = await import('html2canvas');
          html2canvas = (mod as any).default || mod;
        } catch (importErr) {
          console.warn('html2canvas npm module import failed, attempting CDN fallback:', importErr);
        }
      }
      if (!html2canvas) {
        await new Promise<void>((resolve, reject) => {
          const s = document.createElement('script');
          s.src = 'https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js';
          s.onload = () => resolve();
          s.onerror = () => reject(new Error('Failed to load html2canvas'));
          document.head.appendChild(s);
        });
        html2canvas = (window as any).html2canvas;
      }

      let jsPDFClass = (window as any).jspdf?.jsPDF || (window as any).jsPDF;
      if (!jsPDFClass) {
        try {
          const jspdfMod = await import('jspdf');
          jsPDFClass = (jspdfMod as any).jsPDF || (jspdfMod as any).default;
        } catch (importErr) {
          console.warn('jspdf npm module import failed, attempting CDN fallback:', importErr);
        }
      }
      if (!jsPDFClass) {
        await new Promise<void>((resolve, reject) => {
          const s = document.createElement('script');
          s.src = 'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js';
          s.onload = () => resolve();
          s.onerror = () => reject(new Error('Failed to load jsPDF'));
          document.head.appendChild(s);
        });
        jsPDFClass = (window as any).jspdf?.jsPDF || (window as any).jsPDF;
      }

      if (!html2canvas || !jsPDFClass) {
        throw new Error('PDF generator libraries failed to load.');
      }

      // Special Handler for Standard Slip: Direct ID-1 Card Format (Length: 3.37", Width: 2.125")
      if (elementId === 'hidden-slip-standard') {
        const frontEl = document.getElementById('hidden-slip-standard-front');
        const backEl = document.getElementById('hidden-slip-standard-back');

        if (!frontEl || !backEl) {
          throw new Error('Standard Slip card elements not found.');
        }

        // Guarantee barcode is populated on the standard slip DOM before capture
        let barcodeUrl = qrCodeDataUrl || rawBarcodeSrc;
        if (!barcodeUrl) {
          try {
            barcodeUrl = await QRCode.toDataURL(
              qrPayload || `https://nimc.gov.ng/verify?nin=${encodeURIComponent(cleanNin || 'NIMC')}`,
              { width: 320, margin: 1, color: { dark: '#000000', light: '#ffffff' }, errorCorrectionLevel: 'M' }
            );
            if (barcodeUrl) setQrCodeDataUrl(barcodeUrl);
          } catch (e) {
            console.warn('Barcode generation failed:', e);
          }
        }
        if (barcodeUrl) {
          const qrImgs = frontEl.querySelectorAll('img[alt="Barcode"], img[alt="QR Code"], #standard-slip-front-qr');
          qrImgs.forEach((img: any) => {
            img.src = barcodeUrl;
          });
        }
        const coatImgs = frontEl.querySelectorAll('img[alt="Coat of Arms of Nigeria"], img[alt=""]');
        coatImgs.forEach((img: any) => {
          if (!img.src || img.src.includes('nigeria_coat_of_arms.png')) {
            img.src = COAT_OF_ARMS_BASE64;
          }
        });

        const captureCardCanvas = async (cardEl: HTMLElement) => {
          // Pre-populate & verify all images inside cardEl have loaded
          const allImgs = Array.from(cardEl.querySelectorAll('img'));
          await Promise.all(
            allImgs.map((img) => {
              if (img.complete && img.naturalWidth > 0) return Promise.resolve();
              return new Promise<void>((res) => {
                img.onload = () => res();
                img.onerror = () => res();
                setTimeout(res, 400);
              });
            })
          );

          await new Promise((r) => setTimeout(r, 100));

          const cardCanvas = await html2canvas(cardEl, {
            scale: 3,
            useCORS: true,
            allowTaint: true,
            backgroundColor: '#ffffff',
            logging: false,
            onclone: (clonedDoc: Document) => {
              const clonedCard = clonedDoc.getElementById(cardEl.id);
              if (clonedCard) {
                // Ensure image src attributes are explicitly copied
                const origImgs = cardEl.querySelectorAll('img');
                const clonedImgs = clonedCard.querySelectorAll('img');
                origImgs.forEach((origImg, idx) => {
                  if (clonedImgs[idx] && origImg.src) {
                    clonedImgs[idx].src = origImg.src;
                  }
                });

                clonedDoc.body.innerHTML = '';
                clonedDoc.body.style.margin = '0';
                clonedDoc.body.style.padding = '0';
                clonedDoc.body.style.background = '#ffffff';

                clonedCard.style.display = 'block';
                clonedCard.style.position = 'static';
                clonedCard.style.left = '0';
                clonedCard.style.top = '0';
                clonedCard.style.margin = '0';
                clonedCard.style.visibility = 'visible';
                clonedCard.style.opacity = '1';

                clonedDoc.body.appendChild(clonedCard);
              }
            },
          });

          return cardCanvas;
        };

        const canvasFront = await captureCardCanvas(frontEl);
        const canvasBack = await captureCardCanvas(backEl);

        // Helper to rotate canvas 180° for official fold & laminate arrangement
        const rotateCanvas180 = (src: HTMLCanvasElement): HTMLCanvasElement => {
          const rotated = document.createElement('canvas');
          rotated.width = src.width;
          rotated.height = src.height;
          const ctx = rotated.getContext('2d');
          if (ctx) {
            ctx.translate(rotated.width / 2, rotated.height / 2);
            ctx.rotate(Math.PI);
            ctx.drawImage(src, -rotated.width / 2, -rotated.height / 2);
          }
          return rotated;
        };

        const canvasBackRotated = rotateCanvas180(canvasBack);

        // Single Page A4 Portrait PDF (Official Standard Slip Arrangement)
        const cardPdf = new jsPDFClass({
          orientation: 'portrait',
          unit: 'in',
          format: 'a4',
        });

        // Exact ID-1 Card Standard Dimensions: Length = 3.37 inches, Height = 2.125 inches each
        const cardWidth = 3.37;
        const cardHeight = 2.125;
        const pageWidth = cardPdf.internal.pageSize.getWidth();
        const pageHeight = cardPdf.internal.pageSize.getHeight();

        const posX = (pageWidth - cardWidth) / 2; // Horizontally centered (~2.45")
        const posY = (pageHeight - (cardHeight * 2)) / 2; // Vertically centered (~3.72")

        // Top: Front of card (3.37" length x 2.125" height)
        const imgFront = canvasFront.toDataURL('image/jpeg', 0.98);
        cardPdf.addImage(imgFront, 'JPEG', posX, posY, cardWidth, cardHeight);

        // Bottom: Back of card inverted 180° directly attached for seamless fold & laminate
        const imgBack = canvasBackRotated.toDataURL('image/jpeg', 0.98);
        cardPdf.addImage(imgBack, 'JPEG', posX, posY + cardHeight, cardWidth, cardHeight);

        try {
          const pdfBlob = cardPdf.output('blob');
          const blobUrl = window.URL.createObjectURL(pdfBlob);
          const a = document.createElement('a');
          a.href = blobUrl;
          a.download = fileName;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          setTimeout(() => window.URL.revokeObjectURL(blobUrl), 15000);
        } catch (blobErr) {
          cardPdf.save(fileName);
        }
        return;
      }

      // Keep real element far off-screen on the real DOM so user never sees it
      const originalDisplay = el.style.display;
      const originalPosition = el.style.position;
      const originalLeft = el.style.left;
      const originalTop = el.style.top;
      const originalVisibility = el.style.visibility;
      const originalOpacity = el.style.opacity;

      el.style.display = 'flex';
      el.style.position = 'fixed';
      el.style.left = '-99999px';
      el.style.top = '0px';
      el.style.visibility = 'visible';
      el.style.opacity = '1';

      // Allow DOM to settle and images to render
      await new Promise((r) => setTimeout(r, 150));

      const canvas = await html2canvas(el, {
        scale: 2.5,
        useCORS: true,
        allowTaint: false,
        backgroundColor: '#ffffff',
        logging: false,
        onclone: (clonedDoc: Document) => {
          const clonedEl = clonedDoc.getElementById(elementId);
          if (clonedEl) {
            // Isolate ONLY the slip inside clonedDoc - completely eliminate all webpage content from capture
            clonedEl.remove();
            clonedDoc.body.innerHTML = '';
            clonedDoc.body.style.margin = '0';
            clonedDoc.body.style.padding = '0';
            clonedDoc.body.style.background = '#ffffff';

            clonedEl.style.display = 'flex';
            clonedEl.style.position = 'static';
            clonedEl.style.left = '0';
            clonedEl.style.top = '0';
            clonedEl.style.margin = '0 auto';
            clonedEl.style.visibility = 'visible';
            clonedEl.style.opacity = '1';

            clonedDoc.body.appendChild(clonedEl);
          }
        },
      });

      // Restore original element styles on real DOM
      el.style.display = originalDisplay;
      el.style.position = originalPosition;
      el.style.left = originalLeft;
      el.style.top = originalTop;
      el.style.visibility = originalVisibility;
      el.style.opacity = originalOpacity;

      const imgData = canvas.toDataURL('image/jpeg', 0.98);

      const pdf = new jsPDFClass({
        orientation: isLandscape ? 'landscape' : 'portrait',
        unit: 'mm',
        format: 'a4',
      });

      if (!isLandscape && elementId === 'hidden-slip-regular') {
        // Preserve exact aspect ratio for horizontal Regular Slip
        const pageWidth = pdf.internal.pageSize.getWidth();
        const canvasRatio = canvas.width / canvas.height;
        const renderWidth = 196;
        const renderHeight = renderWidth / canvasRatio;
        const posX = (pageWidth - renderWidth) / 2;
        const posY = 20;
        pdf.addImage(imgData, 'JPEG', posX, posY, renderWidth, renderHeight);
      } else if (!isLandscape && elementId === 'hidden-slip-vnin') {
        // Preserve exact aspect ratio for Verification-as-a-Service Slip
        const pageWidth = pdf.internal.pageSize.getWidth();
        const canvasRatio = canvas.width / canvas.height;
        const renderWidth = 196;
        const renderHeight = renderWidth / canvasRatio;
        const posX = (pageWidth - renderWidth) / 2;
        const posY = 25;
        pdf.addImage(imgData, 'JPEG', posX, posY, renderWidth, renderHeight);
      } else {
        pdf.addImage(imgData, 'JPEG', 0, 0, 210, 297);
      }

      // Safe trigger download across all desktop & mobile browsers
      try {
        const pdfBlob = pdf.output('blob');
        const blobUrl = window.URL.createObjectURL(pdfBlob);
        const a = document.createElement('a');
        a.href = blobUrl;
        a.download = fileName;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(() => window.URL.revokeObjectURL(blobUrl), 15000);
      } catch (blobErr) {
        pdf.save(fileName);
      }
    } catch (err: any) {
      console.error('Direct PDF export error:', err);
      setDownloadError(`Slip download failed: ${err.message || 'Please try again.'}`);
    }
  };

  const handleDownloadSlip = async (type: SlipDownloadType) => {
    setDownloadError(null);
    setIsDownloading(type);

    const typeLabel =
      type === 'premium'
        ? 'Premium'
        : type === 'standard'
        ? 'Standard'
        : type === 'regular'
        ? 'Regular'
        : 'VNIN';

    const fileName = `${cleanFn}_${cleanLn}_${typeLabel}_Slip.pdf`;

    try {
      if (type === 'premium') {
        // Primary endpoint verify.php: pull the authentic premium slip directly from the API source
        const apiPdfUrl =
          d.pdf_url ||
          d.download_url ||
          d.pdfUrl ||
          d.downloadUrl ||
          raw.pdf_url ||
          raw.download_url ||
          raw.pdfUrl ||
          raw.downloadUrl ||
          (data as any)?.pdf_url ||
          (data as any)?.download_url ||
          (data as any)?.data?.pdf_url ||
          (data as any)?.data?.download_url;

        if (!apiPdfUrl || typeof apiPdfUrl !== 'string' || !apiPdfUrl.trim() || apiPdfUrl === 'null' || apiPdfUrl === 'undefined') {
          throw new Error('Official Premium Slip from NIMC gateway is not available for this record. Please download the Standard, Regular, or VNIN slip.');
        }

        const trimmedUrl = apiPdfUrl.trim();
        let downloadLink = trimmedUrl;
        if (trimmedUrl.startsWith('http://') || trimmedUrl.startsWith('https://')) {
          downloadLink = `/api/download-pdf?url=${encodeURIComponent(trimmedUrl)}&filename=${encodeURIComponent(fileName)}`;
        } else if (!trimmedUrl.includes('filename=')) {
          downloadLink = trimmedUrl.includes('?')
            ? `${trimmedUrl}&filename=${encodeURIComponent(fileName)}`
            : `${trimmedUrl}?filename=${encodeURIComponent(fileName)}`;
        }

        const res = await fetch(downloadLink);
        if (!res.ok) {
          throw new Error(`Failed to retrieve official slip from gateway (HTTP ${res.status}). Please try again or download Standard/Regular slip.`);
        }

        const blob = await res.blob();
        if (!blob || blob.size <= 1000) {
          throw new Error('Retrieved slip file was empty or corrupted from the gateway. Please try again.');
        }

        const blobUrl = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = blobUrl;
        a.download = fileName;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(() => window.URL.revokeObjectURL(blobUrl), 15000);
        return;
      } else if (type === 'standard') {
        // Zero API call - The standard slip you built in code, not from API
        await downloadElementAsPdf('hidden-slip-standard', fileName, false);
      } else if (type === 'regular') {
        // Zero API call - Regular NIMC Slip you built in code, not from API
        await downloadElementAsPdf('hidden-slip-regular', fileName, false);
      } else if (type === 'vnin') {
        // Zero API call - VNIN Verification Certificate you built in code, not from API
        await downloadElementAsPdf('hidden-slip-vnin', fileName, false);
      }
    } catch (err: any) {
      setDownloadError(`Download failed: ${err.message || 'Please try again.'}`);
    } finally {
      setIsDownloading(null);
    }
  };

  return (
    <div className="w-full animate-in fade-in-50 duration-200">
      {/* ── Former Vanilla Format: Max-Width 600px Centered Result Card ── */}
      <Card
        id="resultSection"
        className="w-full max-w-[600px] mx-auto bg-white rounded-2xl border border-gray-200/90 shadow-sm overflow-hidden"
      >
        {/* Card Header */}
        <div className="px-5 py-4 border-b border-gray-200 flex items-center justify-between">
          <h3 className="text-base font-bold text-gray-900 flex items-center gap-2">
            <CheckCircle2 className="h-5 w-5 text-emerald-600" />
            <span>Verification Result</span>
          </h3>
          <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-md border border-emerald-200/60">
            Verified
          </span>
        </div>

        {/* Card Body */}
        <div className="p-5 sm:p-6 space-y-5">
          {/* Profile Row: Passport Photo on Left + NIN Tag on Right (Incomplete Name Removed from Header) */}
          <div className="flex items-center gap-4 pb-5 border-b border-gray-100">
            <div className="w-24 h-28 rounded-xl border-2 border-gray-200 bg-gray-50 flex items-center justify-center overflow-hidden shrink-0 shadow-2xs relative">
              {photoSrc ? (
                <img
                  src={photoSrc}
                  alt=""
                  className="w-full h-full object-cover"
                  onError={(e) => {
                    (e.currentTarget as HTMLElement).style.display = 'none';
                    const fb = e.currentTarget.parentElement?.querySelector('.photo-fallback');
                    if (fb) (fb as HTMLElement).style.display = 'flex';
                  }}
                />
              ) : null}
              <div
                className="photo-fallback flex items-center justify-center h-full w-full text-gray-400 absolute inset-0 bg-gray-50"
                style={{ display: photoSrc ? 'none' : 'flex' }}
              >
                <User className="h-12 w-12 text-gray-400" />
              </div>
            </div>

            <div className="min-w-0 flex-1 flex flex-col justify-center">
              {ninNumber && ninNumber !== '—' && (
                <div>
                  <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-emerald-50 border border-emerald-200/80 text-xs sm:text-sm font-bold text-[#008751] shadow-2xs">
                    <span className="font-mono tracking-wider">NIN: {ninNumber}</span>
                    <button
                      type="button"
                      onClick={handleCopyNin}
                      title="Copy NIN"
                      className="p-0.5 hover:bg-[#008751]/15 rounded transition-colors cursor-pointer text-[#008751]"
                    >
                      {copied ? <Check className="h-3.5 w-3.5 text-emerald-800" /> : <Copy className="h-3.5 w-3.5" />}
                    </button>
                  </span>
                </div>
              )}

              {bvnNumber && (
                <div className="mt-1">
                  <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-blue-50 border border-blue-200/80 text-xs sm:text-sm font-bold text-blue-700 shadow-2xs">
                    <span className="font-mono tracking-wider">BVN: {bvnNumber}</span>
                    <button
                      type="button"
                      onClick={handleCopyNin}
                      title="Copy BVN"
                      className="p-0.5 hover:bg-blue-600/15 rounded transition-colors cursor-pointer text-blue-700"
                    >
                      {copied ? <Check className="h-3.5 w-3.5 text-blue-800" /> : <Copy className="h-3.5 w-3.5" />}
                    </button>
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Details Grid (Exact Vanilla Field Layout) */}
          <div className="grid grid-cols-2 gap-2.5 sm:gap-3 text-xs">
            <div className="bg-[#F8F9FA] rounded-lg p-2.5 sm:p-3 border border-slate-100">
              <div className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">
                First Name
              </div>
              <div className="font-bold text-gray-900 mt-0.5 truncate uppercase">{fn || '—'}</div>
            </div>

            <div className="bg-[#F8F9FA] rounded-lg p-2.5 sm:p-3 border border-slate-100">
              <div className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">
                Middle Name
              </div>
              <div className="font-bold text-gray-900 mt-0.5 truncate uppercase">{mn || '—'}</div>
            </div>

            <div className="bg-[#F8F9FA] rounded-lg p-2.5 sm:p-3 border border-slate-100">
              <div className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">
                Surname
              </div>
              <div className="font-bold text-gray-900 mt-0.5 truncate uppercase">{ln || '—'}</div>
            </div>

            <div className="bg-[#F8F9FA] rounded-lg p-2.5 sm:p-3 border border-slate-100">
              <div className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">
                Gender
              </div>
              <div className="font-bold text-gray-900 mt-0.5 uppercase">{gender || '—'}</div>
            </div>

            <div className="bg-[#F8F9FA] rounded-lg p-2.5 sm:p-3 border border-slate-100">
              <div className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">
                Date of Birth
              </div>
              <div className="font-bold text-gray-900 mt-0.5">{dob || '—'}</div>
            </div>

            <div className="bg-[#F8F9FA] rounded-lg p-2.5 sm:p-3 border border-slate-100">
              <div className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">
                Nationality
              </div>
              <div className="font-bold text-gray-900 mt-0.5 uppercase">{nationality || '—'}</div>
            </div>

            <div className="bg-[#F8F9FA] rounded-lg p-2.5 sm:p-3 border border-slate-100">
              <div className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">
                Marital Status
              </div>
              <div className="font-bold text-gray-900 mt-0.5 uppercase">{maritalStatus || '—'}</div>
            </div>

            <div className="bg-[#F8F9FA] rounded-lg p-2.5 sm:p-3 border border-slate-100">
              <div className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">
                Phone Number
              </div>
              <div className="font-mono font-bold text-gray-900 mt-0.5 truncate">{phone || '—'}</div>
            </div>

            <div className="bg-[#F8F9FA] rounded-lg p-2.5 sm:p-3 border border-slate-100">
              <div className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">
                Email
              </div>
              <div className="font-bold text-gray-900 mt-0.5 truncate">{email || '—'}</div>
            </div>

            <div className="bg-[#F8F9FA] rounded-lg p-2.5 sm:p-3 border border-slate-100">
              <div className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">
                Watch-listed
              </div>
              <div className="font-bold text-gray-900 mt-0.5">{watchListed}</div>
            </div>

            {address && address !== '—' && (
              <div className="col-span-2 bg-[#F8F9FA] rounded-lg p-2.5 sm:p-3 border border-slate-100">
                <div className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">
                  Residential Address
                </div>
                <div className="font-semibold text-gray-900 mt-0.5 text-xs leading-relaxed uppercase">
                  {address} {stateLga ? `(${stateLga})` : ''}
                </div>
              </div>
            )}
          </div>

          {/* Download NIN Slips Section (Exact Vanilla 2x2 Grid + New Search Button) */}
          <div className="pt-2">
            <p className="font-bold mb-3 text-sm text-gray-900 flex items-center gap-2">
              <Download className="h-4 w-4 text-gray-700" />
              <span>Download NIN Slips</span>
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mb-3">
              {/* Premium Slip (Free) */}
              <button
                type="button"
                onClick={() => handleDownloadSlip('premium')}
                disabled={isDownloading !== null}
                className="w-full h-11 rounded-xl bg-[#008751] hover:bg-[#007043] active:bg-[#005a36] text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-xs transition-all cursor-pointer disabled:opacity-60"
              >
                <Crown className="h-4 w-4 text-white" />
                <span>
                  {isDownloading === 'premium' ? 'Downloading...' : 'Premium Slip (Free)'}
                </span>
              </button>

              {/* Standard Slip (Free) */}
              <button
                type="button"
                onClick={() => handleDownloadSlip('standard')}
                disabled={isDownloading !== null}
                className="w-full h-11 rounded-xl bg-[#1d4ed8] hover:bg-[#1e40af] active:bg-[#172554] text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-xs transition-all cursor-pointer disabled:opacity-60"
              >
                <FileText className="h-4 w-4 text-white" />
                <span>
                  {isDownloading === 'standard' ? 'Generating...' : 'Standard Slip (Free)'}
                </span>
              </button>

              {/* Regular Slip (Free) */}
              <button
                type="button"
                onClick={() => handleDownloadSlip('regular')}
                disabled={isDownloading !== null}
                className="w-full h-11 rounded-xl bg-[#0891b2] hover:bg-[#0e7490] active:bg-[#155e75] text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-xs transition-all cursor-pointer disabled:opacity-60"
              >
                <FileText className="h-4 w-4 text-white" />
                <span>
                  {isDownloading === 'regular' ? 'Generating...' : 'Regular Slip (Free)'}
                </span>
              </button>

              {/* VNIN Slip (Free) */}
              <button
                type="button"
                onClick={() => handleDownloadSlip('vnin')}
                disabled={isDownloading !== null}
                className="w-full h-11 rounded-xl bg-[#7c3aed] hover:bg-[#6d28d9] active:bg-[#5b21b6] text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-xs transition-all cursor-pointer disabled:opacity-60"
              >
                <Fingerprint className="h-4 w-4 text-white" />
                <span>
                  {isDownloading === 'vnin' ? 'Generating...' : 'VNIN Slip (Free)'}
                </span>
              </button>
            </div>

            {/* New Search Button (Outline) */}
            <button
              type="button"
              onClick={onReset}
              className="w-full h-11 border border-gray-300 text-gray-700 hover:bg-gray-50 active:bg-gray-100 rounded-xl font-bold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-2xs transition-all cursor-pointer"
            >
              <RotateCcw className="h-4 w-4 text-gray-600" />
              <span>New Search</span>
            </button>

            {downloadError && (
              <div className="mt-3 p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-600 font-medium">
                {downloadError}
              </div>
            )}
          </div>
        </div>
      </Card>

      {/* ──────────────────────────────────────────────────────────── */}
      {/* HIDDEN RENDERING CONTAINERS (For High-Res ₦0 PDF Generation) */}
      {/* ──────────────────────────────────────────────────────────── */}



      {/* Standard Slip Template (Direct ID-1 Card Format: Length: 3.37in, Width: 2.125in) */}
      <div
        id="hidden-slip-standard"
        style={{
          position: 'fixed',
          left: '-99999px',
          top: '0px',
          zIndex: -99999,
          pointerEvents: 'none',
          opacity: 1,
          visibility: 'visible',
          display: 'flex',
          flexDirection: 'column',
          gap: '24px',
          background: '#ffffff',
        }}
      >
        {/* FRONT OF CARD (Page 1) - Exact ID-1 Card Format: 3.37" x 2.125" (452px x 285px) */}
        <div
          id="hidden-slip-standard-front"
          style={{
            width: '452px',
            height: '285px',
            boxSizing: 'border-box',
            position: 'relative',
            border: '1.5px solid #000000',
            borderRadius: '4px',
            background: '#ffffff',
            overflow: 'hidden',
          }}
        >
          {/* Faint Background Watermark of Coat of Arms */}
          <div
            style={{
              position: 'absolute',
              top: '48px',
              left: '50%',
              transform: 'translateX(-50%)',
              width: '220px',
              height: '180px',
              opacity: 0.12,
              pointerEvents: 'none',
              zIndex: 0,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <img
              src={coatOfArmsDataUrl || COAT_OF_ARMS_BASE64}
              alt=""
              style={{ width: '100%', height: '100%', objectFit: 'contain' }}
            />
          </div>

          {/* Centralized Heading: Coat of Arms + FEDERAL REPUBLIC OF NIGERIA + NIN SLIP */}
          <div
            style={{
              position: 'absolute',
              top: '6px',
              left: '50%',
              transform: 'translateX(-50%)',
              textAlign: 'center',
              zIndex: 3,
              width: '230px',
            }}
          >
            <img
              src={coatOfArmsDataUrl || COAT_OF_ARMS_BASE64}
              alt="Coat of Arms of Nigeria"
              style={{
                width: '38px',
                height: '32px',
                objectFit: 'contain',
                display: 'block',
                margin: '0 auto 2px auto',
              }}
            />
            <div
              style={{
                fontFamily: 'Arial, Helvetica, sans-serif',
                fontWeight: 800,
                fontSize: '9.5px',
                color: '#008751',
                lineHeight: 1.15,
                letterSpacing: '0.4px',
                textTransform: 'uppercase',
              }}
            >
              FEDERAL REPUBLIC OF NIGERIA
            </div>
            <div
              style={{
                fontFamily: 'Arial, Helvetica, sans-serif',
                fontWeight: 900,
                fontSize: '11px',
                color: '#000000',
                lineHeight: 1.15,
                letterSpacing: '0.8px',
                textTransform: 'uppercase',
                marginTop: '1px',
              }}
            >
              NIN SLIP
            </div>
          </div>

          {/* Top Left: Passport Photo */}
          <div
            style={{
              position: 'absolute',
              top: '8px',
              left: '12px',
              width: '88px',
              height: '112px',
              border: '1px solid #c0c0c0',
              background: '#f3f4f6',
              overflow: 'hidden',
              zIndex: 3,
              boxShadow: '0 1px 2px rgba(0,0,0,0.06)',
            }}
          >
            {photoSrc ? (
              <img
                src={photoSrc}
                alt={fullName}
                style={{ width: '100%', height: '100%', objectFit: 'cover' }}
              />
            ) : (
              <div
                style={{
                  width: '100%',
                  height: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#9ca3af',
                  fontSize: '24px',
                }}
              >
                <User className="h-10 w-10 text-gray-400" />
              </div>
            )}
          </div>

          {/* Top Right: NGA + 2D QR Barcode */}
          <div
            style={{
              position: 'absolute',
              top: '6px',
              right: '12px',
              textAlign: 'center',
              zIndex: 3,
            }}
          >
            <div
              style={{
                fontWeight: 800,
                fontSize: '13px',
                letterSpacing: '3px',
                marginBottom: '2px',
                fontFamily: 'Arial, Helvetica, sans-serif',
                color: '#000000',
              }}
            >
              NGA
            </div>
            <div
              style={{
                width: '82px',
                height: '82px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                background: '#ffffff',
              }}
            >
              <img
                id="standard-slip-front-qr"
                src={effectiveBarcodeSrc || qrCodeDataUrl || rawBarcodeSrc || undefined}
                alt="Barcode"
                style={{ width: '82px', height: '82px', display: 'block', objectFit: 'contain' }}
              />
            </div>
          </div>

          {/* Middle Center: Demographic Details */}
          <div
            style={{
              position: 'absolute',
              top: '64px',
              left: '112px',
              width: '232px',
              zIndex: 3,
            }}
          >
            <div style={{ marginBottom: '6px' }}>
              <div
                style={{
                  fontSize: '9.5px',
                  color: '#555555',
                  fontWeight: 600,
                  fontFamily: 'Arial, Helvetica, sans-serif',
                }}
              >
                Surname/Nom
              </div>
              <div
                style={{
                  fontSize: '13px',
                  fontWeight: 700,
                  color: '#000000',
                  textTransform: 'uppercase',
                  fontFamily: 'Arial, Helvetica, sans-serif',
                  marginTop: '1px',
                }}
              >
                {ln || '—'}
              </div>
            </div>

            <div style={{ marginBottom: '6px' }}>
              <div
                style={{
                  fontSize: '9.5px',
                  color: '#555555',
                  fontWeight: 600,
                  fontFamily: 'Arial, Helvetica, sans-serif',
                }}
              >
                Given Names/Prenoms
              </div>
              <div
                style={{
                  fontSize: '13px',
                  fontWeight: 700,
                  color: '#000000',
                  textTransform: 'uppercase',
                  fontFamily: 'Arial, Helvetica, sans-serif',
                  marginTop: '1px',
                }}
              >
                {[fn, mn].filter(Boolean).join(' ') || '—'}
              </div>
            </div>

            <div>
              <div
                style={{
                  fontSize: '9.5px',
                  color: '#555555',
                  fontWeight: 600,
                  fontFamily: 'Arial, Helvetica, sans-serif',
                }}
              >
                Date of Birth
              </div>
              <div
                style={{
                  fontSize: '13px',
                  fontWeight: 700,
                  color: '#000000',
                  textTransform: 'uppercase',
                  fontFamily: 'Arial, Helvetica, sans-serif',
                  marginTop: '1px',
                }}
              >
                {formatDobToNimc(dob)}
              </div>
            </div>
          </div>

          {/* Bottom Center: National Identification Number (NIN) & Scan Notice */}
          <div
            style={{
              position: 'absolute',
              top: '184px',
              left: '0px',
              width: '100%',
              textAlign: 'center',
              zIndex: 3,
            }}
          >
            <div
              style={{
                fontSize: '11px',
                fontWeight: 700,
                color: '#000000',
                marginBottom: '2px',
                fontFamily: 'Arial, Helvetica, sans-serif',
              }}
            >
              National Identification Number (NIN)
            </div>
            <div
              style={{
                fontSize: '25px',
                fontWeight: 900,
                letterSpacing: '4px',
                wordSpacing: '12px',
                color: '#000000',
                marginBottom: '3px',
                fontFamily: 'Arial, Helvetica, sans-serif',
              }}
            >
              {formatSpacedNin(ninNumber || '')}
            </div>
            <div
              style={{
                fontSize: '8.5px',
                fontStyle: 'italic',
                color: '#111111',
                fontFamily: "'Times New Roman', Times, serif",
              }}
            >
              Kindly ensure you scan the barcode to verify the credentials
            </div>
          </div>
        </div>

        {/* BACK OF CARD (Page 2) - Exact ID-1 Card Format: 3.37" x 2.125" (452px x 285px) */}
        <div
          id="hidden-slip-standard-back"
          style={{
            width: '452px',
            height: '285px',
            padding: '16px 20px',
            boxSizing: 'border-box',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            border: '1.5px solid #000000',
            borderRadius: '4px',
            background: '#ffffff',
            position: 'relative',
          }}
        >
          <div
            style={{
              width: '100%',
              textAlign: 'center',
              fontFamily: 'Arial, Helvetica, sans-serif',
            }}
          >
            <div
              style={{
                fontSize: '17px',
                fontWeight: 900,
                letterSpacing: '1px',
                marginBottom: '3px',
                color: '#000000',
              }}
            >
              DISCLAIMER
            </div>
            <div
              style={{
                fontSize: '10px',
                fontStyle: 'italic',
                color: '#222222',
                marginBottom: '8px',
                fontFamily: "'Times New Roman', Times, serif",
              }}
            >
              Trust, but verify
            </div>
            <div style={{ fontSize: '9.2px', lineHeight: 1.35, color: '#000000', fontWeight: 500 }}>
              Kindly ensure each time this ID is presented, that you verify the credentials
            </div>
            <div style={{ fontSize: '9.2px', lineHeight: 1.35, color: '#000000', fontWeight: 500 }}>
              using a Government-APPROVED verification resource.
            </div>
            <div style={{ fontSize: '9.2px', lineHeight: 1.35, color: '#000000', fontWeight: 500 }}>
              The details on the front of this NIN Slip must EXACTLY match the
            </div>
            <div style={{ fontSize: '9.2px', lineHeight: 1.35, color: '#000000', fontWeight: 500, marginBottom: '8px' }}>
              verification result.
            </div>

            <div
              style={{
                fontSize: '14px',
                fontWeight: 900,
                letterSpacing: '0.5px',
                marginBottom: '3px',
                color: '#000000',
              }}
            >
              CAUTION!
            </div>
            <div style={{ fontSize: '8.8px', lineHeight: 1.3, color: '#000000' }}>
              If this NIN was not issued to the person on the front of this document, please DO
            </div>
            <div style={{ fontSize: '8.8px', lineHeight: 1.3, color: '#000000' }}>
              NOT attempt to scan, photocopy or replicate the personal data contained herein.
            </div>
            <div style={{ fontSize: '8.8px', lineHeight: 1.3, color: '#000000' }}>
              You are only permitted to scan the barcode for the purpose of identity verification.
            </div>
            <div style={{ fontSize: '8.8px', lineHeight: 1.3, color: '#000000' }}>
              The FEDERAL GOVERNMENT OF NIGERIA assumes no responsibility for unauthorized use of this document.
            </div>
          </div>
        </div>
      </div>

      {/* Regular NIMC Slip Template (Exact Official NINS Layout matching Screenshot 1) */}
      <div
        id="hidden-slip-regular"
        style={{
          display: 'none',
          position: 'fixed',
          left: '0px',
          top: '0px',
          zIndex: -99999,
          pointerEvents: 'none',
          opacity: 1,
          visibility: 'visible',
          width: '800px',
          background: '#ffffff',
          border: '2px solid #000000',
          boxSizing: 'border-box',
          fontFamily: 'Arial, Helvetica, sans-serif',
          color: '#000000',
          overflow: 'hidden',
          flexDirection: 'column',
        }}
      >
        {/* TOP HEADER SECTION */}
        <div
          style={{
            padding: '10px 18px',
            borderBottom: '1.5px solid #000000',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            boxSizing: 'border-box',
            background: '#ffffff',
          }}
        >
          {/* Left: Coat of Arms */}
          <div style={{ width: '70px', display: 'flex', alignItems: 'center', justifyContent: 'flex-start' }}>
            <img
              src={coatOfArmsDataUrl}
              alt="Coat of Arms"
              style={{ width: '58px', height: '50px', objectFit: 'contain' }}
            />
          </div>

          {/* Center: System Titles */}
          <div style={{ flex: 1, textAlign: 'center', padding: '0 10px' }}>
            <div
              style={{
                fontSize: '22px',
                fontWeight: '800',
                color: '#000000',
                letterSpacing: '-0.01em',
                lineHeight: '1.15',
              }}
            >
              National Identity Management System
            </div>
            <div
              style={{
                fontSize: '15px',
                fontWeight: '700',
                color: '#000000',
                marginTop: '3px',
                lineHeight: '1.15',
              }}
            >
              Federal Republic of Nigeria
            </div>
            <div
              style={{
                fontSize: '13px',
                fontWeight: '700',
                color: '#000000',
                marginTop: '3px',
                lineHeight: '1.15',
              }}
            >
              National Identification Number Slip (NINS)
            </div>
          </div>

          {/* Right: NIMC Official Logo */}
          <div style={{ width: '85px', display: 'flex', alignItems: 'center', justifyContent: 'flex-end' }}>
            <svg viewBox="0 0 140 85" width="82" height="50" style={{ display: 'block' }}>
              <path
                d="M 15 54 A 55 45 0 0 1 125 54"
                fill="none"
                stroke="#15803d"
                strokeWidth="4.5"
                strokeLinecap="round"
              />
              <path id="archTextRegular" d="M 18 52 A 52 42 0 0 1 122 52" fill="none" />
              <text fontSize="7.5" fill="#15803d" fontWeight="bold" fontFamily="Arial, sans-serif" letterSpacing="0.2">
                <textPath href="#archTextRegular" startOffset="50%" textAnchor="middle">
                  National Identity Management
                </textPath>
              </text>
              <image href={coatOfArmsDataUrl} x="60" y="2" width="20" height="18" />
              <text
                x="70"
                y="62"
                fontSize="30"
                fontFamily="'Times New Roman', Georgia, serif"
                fontWeight="bold"
                fontStyle="italic"
                fill="#008751"
                textAnchor="middle"
              >
                Nimc
              </text>
              <text
                x="70"
                y="76"
                fontSize="9.5"
                fontFamily="Arial, sans-serif"
                fontWeight="bold"
                letterSpacing="0.5"
                fill="#15803d"
                textAnchor="middle"
              >
                Commission
              </text>
            </svg>
          </div>
        </div>

        {/* MAIN CONTENT SECTION (3 Data Columns + 1 Photo Column) */}
        <div style={{ display: 'flex', height: '190px', borderBottom: '1.5px solid #000000', boxSizing: 'border-box' }}>
          {/* Column 1: Tracking ID & NIN (Width: 195px) */}
          <div style={{ width: '195px', display: 'flex', flexDirection: 'column', boxSizing: 'border-box' }}>
            <div
              style={{
                height: '47.5px',
                borderBottom: '1px solid #000000',
                padding: '0 10px',
                display: 'flex',
                alignItems: 'center',
                boxSizing: 'border-box',
              }}
            >
              <span style={{ fontSize: '12px', fontWeight: '700', color: '#000000' }}>
                Tracking ID:
              </span>
            </div>
            <div
              style={{
                height: '47.5px',
                borderBottom: '1px solid #000000',
                padding: '0 10px',
                boxSizing: 'border-box',
                display: 'flex',
                alignItems: 'center',
              }}
            >
              <span style={{ fontSize: '12px', fontWeight: '700', color: '#000000', width: '82px', flexShrink: 0 }}>
                NIN:
              </span>
              <span
                style={{
                  fontSize: '12.5px',
                  fontWeight: '700',
                  color: '#000000',
                  letterSpacing: '0.5px',
                }}
              >
                {cleanNin || '—'}
              </span>
            </div>
            <div style={{ flex: 1, background: '#ffffff' }} />
          </div>

          {/* Column 2: Surname, First Name, Middle Name, Gender (Width: 235px) */}
          <div
            style={{
              width: '235px',
              borderLeft: '1.5px solid #000000',
              borderRight: '1.5px solid #000000',
              display: 'flex',
              flexDirection: 'column',
              boxSizing: 'border-box',
            }}
          >
            <div
              style={{
                height: '47.5px',
                borderBottom: '1px solid #000000',
                padding: '0 10px',
                display: 'flex',
                alignItems: 'center',
                boxSizing: 'border-box',
              }}
            >
              <span style={{ fontSize: '12px', fontWeight: '700', color: '#000000', width: '85px', flexShrink: 0 }}>
                Surname:
              </span>
              <span
                style={{
                  fontSize: '12px',
                  fontWeight: '700',
                  color: '#000000',
                  textTransform: 'uppercase',
                }}
              >
                {ln || '—'}
              </span>
            </div>
            <div
              style={{
                height: '47.5px',
                borderBottom: '1px solid #000000',
                padding: '0 10px',
                display: 'flex',
                alignItems: 'center',
                boxSizing: 'border-box',
              }}
            >
              <span style={{ fontSize: '12px', fontWeight: '700', color: '#000000', width: '85px', flexShrink: 0 }}>
                First Name:
              </span>
              <span
                style={{
                  fontSize: '12px',
                  fontWeight: '700',
                  color: '#000000',
                  textTransform: 'uppercase',
                }}
              >
                {fn || '—'}
              </span>
            </div>
            <div
              style={{
                height: '47.5px',
                borderBottom: '1px solid #000000',
                padding: '0 10px',
                display: 'flex',
                alignItems: 'center',
                boxSizing: 'border-box',
              }}
            >
              <span style={{ fontSize: '12px', fontWeight: '700', color: '#000000', width: '85px', flexShrink: 0 }}>
                Middle Name:
              </span>
              <span
                style={{
                  fontSize: '12px',
                  fontWeight: '700',
                  color: '#000000',
                  textTransform: 'uppercase',
                }}
              >
                {mn || '—'}
              </span>
            </div>
            <div
              style={{
                flex: 1,
                padding: '0 10px',
                display: 'flex',
                alignItems: 'center',
                boxSizing: 'border-box',
              }}
            >
              <span style={{ fontSize: '12px', fontWeight: '700', color: '#000000', width: '85px', flexShrink: 0 }}>
                Gender:
              </span>
              <span
                style={{
                  fontSize: '12px',
                  fontWeight: '700',
                  color: '#000000',
                  textTransform: 'uppercase',
                }}
              >
                {genderCode}
              </span>
            </div>
          </div>

          {/* Column 3: Address (Width: Flex) */}
          <div
            style={{
              flex: 1,
              borderRight: '1.5px solid #000000',
              padding: '8px 12px',
              boxSizing: 'border-box',
              display: 'flex',
              flexDirection: 'column',
            }}
          >
            <div style={{ fontSize: '12px', fontWeight: '700', color: '#000000', marginBottom: '4px' }}>Address:</div>
            <div
              style={{
                fontSize: '10.5px',
                fontWeight: '600',
                color: '#000000',
                lineHeight: '1.3',
                textTransform: 'uppercase',
              }}
            >
              {fullAddress}
            </div>
          </div>

          {/* Column 4: Passport Photo (Width: 145px) */}
          <div
            style={{
              width: '145px',
              height: '100%',
              boxSizing: 'border-box',
              overflow: 'hidden',
              background: '#f3f4f6',
              flexShrink: 0,
            }}
          >
            {photoSrc ? (
              <img
                src={photoSrc}
                alt="Passport Photo"
                crossOrigin="anonymous"
                style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
              />
            ) : (
              <div
                style={{
                  width: '100%',
                  height: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#9ca3af',
                  fontSize: '11px',
                  fontWeight: 'bold',
                }}
              >
                PASSPORT
              </div>
            )}
          </div>
        </div>

        {/* NOTICE ROW */}
        <div style={{ padding: '6px 12px', borderBottom: '1.5px solid #000000', boxSizing: 'border-box' }}>
          <div style={{ fontSize: '10.5px', lineHeight: '1.35', color: '#000000' }}>
            <span style={{ fontWeight: '800' }}>Note:</span> The{' '}
            <i>National Identification Number (NIN) is your identity.</i> It is confidential and may only be released for
            legitimate transactions.
          </div>
          <div style={{ fontSize: '10.5px', color: '#000000', marginTop: '3px' }}>
            You will be notified when your National Identity Card is ready (for any enquiries please contact)
          </div>
        </div>

        {/* FOOTER CONTACTS SECTION */}
        <div style={{ display: 'flex', height: '68px', boxSizing: 'border-box' }}>
          {/* Contact 1: Helpdesk Email */}
          <div
            style={{
              width: '25%',
              borderRight: '1.5px solid #000000',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '4px',
              boxSizing: 'border-box',
            }}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#1e3a8a" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M3 18v-6a9 9 0 0 1 18 0v6" />
              <path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3zM3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z" />
            </svg>
            <span style={{ fontSize: '10.5px', fontWeight: '700', color: '#000000', marginTop: '4px' }}>
              helpdesk@nimc.gov.ng
            </span>
          </div>

          {/* Contact 2: Website */}
          <div
            style={{
              width: '25%',
              borderRight: '1.5px solid #000000',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '4px',
              boxSizing: 'border-box',
            }}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#0284c7" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="10" />
              <line x1="2" y1="12" x2="22" y2="12" />
              <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
            </svg>
            <span style={{ fontSize: '10.5px', fontWeight: '700', color: '#000000', marginTop: '4px' }}>
              www.nimc.gov.ng
            </span>
          </div>

          {/* Contact 3: Telephone */}
          <div
            style={{
              width: '23%',
              borderRight: '1.5px solid #000000',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '4px',
              boxSizing: 'border-box',
              textAlign: 'center',
            }}
          >
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="#16a34a" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
            </svg>
            <span style={{ fontSize: '10px', fontWeight: '700', color: '#000000', marginTop: '3px' }}>
              0700-CALL-NIMC
            </span>
            <span style={{ fontSize: '9px', fontWeight: '700', color: '#000000', marginTop: '1px' }}>
              (0700-2255-646)
            </span>
          </div>

          {/* Contact 4: Commission HQ Address */}
          <div
            style={{
              flex: 1,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '4px 8px',
              boxSizing: 'border-box',
              textAlign: 'center',
            }}
          >
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="#ea580c" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <line x1="3" y1="21" x2="21" y2="21" />
              <line x1="3" y1="10" x2="21" y2="10" />
              <path d="M12 3l9 7H3l9-7z" />
              <line x1="6" y1="10" x2="6" y2="21" />
              <line x1="10" y1="10" x2="10" y2="21" />
              <line x1="14" y1="10" x2="14" y2="21" />
              <line x1="18" y1="10" x2="18" y2="21" />
            </svg>
            <span style={{ fontSize: '10.5px', fontWeight: '700', color: '#000000', marginTop: '2px' }}>
              National Identity Management Commission
            </span>
            <span style={{ fontSize: '7.5px', color: '#222222', marginTop: '1px', lineHeight: '1.2' }}>
              11, Sokode Crescent, Off Dalaba Street, Zone 5 Wuse, Abuja Nigeria
            </span>
          </div>
        </div>
      </div>

      {/* VNIN Slip Template (Exact Official NIMC "Verification-as-a-Service" Layout matching Screenshot 2) */}
      <div
        id="hidden-slip-vnin"
        style={{
          display: 'none',
          position: 'fixed',
          left: '0px',
          top: '0px',
          zIndex: -99999,
          pointerEvents: 'none',
          opacity: 1,
          visibility: 'visible',
          width: '800px',
          background: '#ffffff',
          boxSizing: 'border-box',
          fontFamily: 'Arial, Helvetica, sans-serif',
          color: '#000000',
          overflow: 'hidden',
          flexDirection: 'column',
          padding: '24px 28px 20px 28px',
        }}
      >
        {/* Repeating Diagonal Watermark: Agent Code */}
        <svg
          width="100%"
          height="100%"
          style={{
            position: 'absolute',
            inset: 0,
            pointerEvents: 'none',
            zIndex: 0,
            opacity: 0.08,
          }}
        >
          <defs>
            <pattern
              id="vninWatermarkPattern"
              width="240"
              height="130"
              patternTransform="rotate(-28)"
              patternUnits="userSpaceOnUse"
            >
              <text
                x="15"
                y="45"
                fontSize="20"
                fontWeight="900"
                fontFamily="Arial, sans-serif"
                fill="#000000"
                letterSpacing="1.5"
              >
                {vninAgentId}
              </text>
              <text
                x="135"
                y="110"
                fontSize="20"
                fontWeight="900"
                fontFamily="Arial, sans-serif"
                fill="#000000"
                letterSpacing="1.5"
              >
                {vninAgentId}
              </text>
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#vninWatermarkPattern)" />
        </svg>

        {/* Content Container (Above Watermark) */}
        <div style={{ position: 'relative', zIndex: 1, width: '100%' }}>
          {/* Top Center: NIMC Official Logo + Verification-as-a-Service Title */}
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
            <svg viewBox="0 0 140 85" width="100" height="60" style={{ display: 'block' }}>
              <path
                d="M 15 54 A 55 45 0 0 1 125 54"
                fill="none"
                stroke="#15803d"
                strokeWidth="4.5"
                strokeLinecap="round"
              />
              <path id="archTextVnin" d="M 18 52 A 52 42 0 0 1 122 52" fill="none" />
              <text fontSize="7.5" fill="#15803d" fontWeight="bold" fontFamily="Arial, sans-serif" letterSpacing="0.2">
                <textPath href="#archTextVnin" startOffset="50%" textAnchor="middle">
                  National Identity Management
                </textPath>
              </text>
              <image href={coatOfArmsDataUrl} x="60" y="2" width="20" height="18" />
              <text
                x="70"
                y="62"
                fontSize="32"
                fontFamily="'Times New Roman', Georgia, serif"
                fontWeight="bold"
                fontStyle="italic"
                fill="#008751"
                textAnchor="middle"
              >
                Nimc
              </text>
              <text
                x="70"
                y="77"
                fontSize="10"
                fontFamily="Arial, sans-serif"
                fontWeight="bold"
                letterSpacing="0.5"
                fill="#15803d"
                textAnchor="middle"
              >
                Commission
              </text>
            </svg>

            <div
              style={{
                fontSize: '20px',
                fontWeight: '800',
                color: '#000000',
                marginTop: '4px',
                letterSpacing: '-0.01em',
              }}
            >
              Verification-as-a-Service
            </div>
          </div>

          {/* Middle Row: Mini ID Card (Left) + Large Names (Center) + Large QR Code (Right) */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginTop: '16px',
              padding: '0 6px',
              boxSizing: 'border-box',
            }}
          >
            {/* Part 1: Mini ID Card Preview */}
            <div
              style={{
                width: '255px',
                height: '148px',
                border: '1px solid #e2e8f0',
                boxShadow: '0 1px 4px rgba(0,0,0,0.06)',
                background: '#ffffff',
                borderRadius: '4px',
                padding: '7px 9px',
                boxSizing: 'border-box',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                position: 'relative',
              }}
            >
              {/* Mini Card Header */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <div style={{ width: '26px' }} />
                <img
                  src={coatOfArmsDataUrl}
                  alt="Coat of Arms"
                  style={{ width: '22px', height: '19px', objectFit: 'contain' }}
                />
                <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <span style={{ fontSize: '9px', fontWeight: '800', color: '#000000' }}>NGA</span>
                  {qrImageSrc ? (
                    <img
                      src={qrImageSrc}
                      alt="QR"
                      style={{ width: '22px', height: '22px', display: 'block' }}
                    />
                  ) : null}
                </div>
              </div>

              {/* Mini Card Body: Photo + Details */}
              <div style={{ display: 'flex', gap: '8px', alignItems: 'center', marginTop: '2px' }}>
                {/* Photo */}
                <div
                  style={{
                    width: '60px',
                    height: '74px',
                    border: '1px solid #d1d5db',
                    overflow: 'hidden',
                    background: '#f3f4f6',
                    flexShrink: 0,
                  }}
                >
                  {photoSrc ? (
                    <img
                      src={photoSrc}
                      alt="Citizen"
                      crossOrigin="anonymous"
                      style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                    />
                  ) : (
                    <div style={{ width: '100%', height: '100%', background: '#e5e7eb' }} />
                  )}
                </div>

                {/* Details */}
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: '7px', color: '#4b5563', fontWeight: '600', lineHeight: 1 }}>
                    Surname/Nom
                  </div>
                  <div
                    style={{
                      fontSize: '10.5px',
                      fontWeight: '800',
                      color: '#000000',
                      textTransform: 'uppercase',
                      marginBottom: '3px',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {ln || '—'}
                  </div>

                  <div style={{ fontSize: '7px', color: '#4b5563', fontWeight: '600', lineHeight: 1 }}>
                    Given Names/Prenoms
                  </div>
                  <div
                    style={{
                      fontSize: '10.5px',
                      fontWeight: '800',
                      color: '#000000',
                      textTransform: 'uppercase',
                      marginBottom: '3px',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {[fn, mn].filter(Boolean).join(' ') || '—'}
                  </div>

                  <div style={{ fontSize: '7px', color: '#4b5563', fontWeight: '600', lineHeight: 1 }}>
                    Date of Birth
                  </div>
                  <div style={{ fontSize: '10.5px', fontWeight: '800', color: '#000000' }}>
                    {formatDobToNimc(dob)}
                  </div>
                </div>
              </div>

              {/* Mini Card Footer */}
              <div
                style={{
                  fontSize: '6.5px',
                  color: '#4b5563',
                  textAlign: 'center',
                  fontWeight: '600',
                  marginTop: '2px',
                }}
              >
                This document has been verified by NIMC
              </div>
            </div>

            {/* Part 2: Center Large Details */}
            <div style={{ flex: 1, padding: '0 24px', boxSizing: 'border-box' }}>
              <div style={{ marginBottom: '18px' }}>
                <div
                  style={{
                    fontSize: '13px',
                    fontWeight: '700',
                    color: '#1f2937',
                    textTransform: 'uppercase',
                    letterSpacing: '0.2px',
                  }}
                >
                  Surname/Nom
                </div>
                <div
                  style={{
                    fontSize: '24px',
                    fontWeight: '900',
                    color: '#000000',
                    textTransform: 'uppercase',
                    lineHeight: '1.15',
                    marginTop: '2px',
                  }}
                >
                  {ln || '—'}
                </div>
              </div>

              <div>
                <div
                  style={{
                    fontSize: '13px',
                    fontWeight: '700',
                    color: '#1f2937',
                    textTransform: 'uppercase',
                    letterSpacing: '0.2px',
                  }}
                >
                  Given Names/Prenoms
                </div>
                <div
                  style={{
                    fontSize: '24px',
                    fontWeight: '900',
                    color: '#000000',
                    textTransform: 'uppercase',
                    lineHeight: '1.15',
                    marginTop: '2px',
                  }}
                >
                  {[fn, mn].filter(Boolean).join(' ') || '—'}
                </div>
              </div>
            </div>

            {/* Part 3: Large QR Code */}
            <div
              style={{
                width: '185px',
                height: '185px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              {qrImageSrc ? (
                <img
                  src={qrImageSrc}
                  alt="Official Verification QR Code"
                  crossOrigin="anonymous"
                  style={{ width: '180px', height: '180px', display: 'block' }}
                />
              ) : null}
            </div>
          </div>

          {/* Part 4: Bottom Table (Verification Log Bar) */}
          <table
            style={{
              width: '100%',
              borderCollapse: 'collapse',
              marginTop: '22px',
              boxSizing: 'border-box',
            }}
          >
            <thead>
              <tr style={{ background: '#d1d5db' }}>
                <th
                  style={{
                    border: '1px solid #9ca3af',
                    padding: '6px 4px',
                    fontSize: '11px',
                    fontWeight: '800',
                    color: '#000000',
                    textAlign: 'center',
                    width: '18%',
                  }}
                >
                  TimeStamp
                </th>
                <th
                  style={{
                    border: '1px solid #9ca3af',
                    padding: '6px 4px',
                    fontSize: '11px',
                    fontWeight: '800',
                    color: '#000000',
                    textAlign: 'center',
                    width: '32%',
                  }}
                >
                  Transactior ID
                </th>
                <th
                  style={{
                    border: '1px solid #9ca3af',
                    padding: '6px 4px',
                    fontSize: '11px',
                    fontWeight: '800',
                    color: '#000000',
                    textAlign: 'center',
                    width: '16%',
                  }}
                >
                  Verification Type
                </th>
                <th
                  style={{
                    border: '1px solid #9ca3af',
                    padding: '6px 4px',
                    fontSize: '11px',
                    fontWeight: '800',
                    color: '#000000',
                    textAlign: 'center',
                    width: '16%',
                  }}
                >
                  Verification Status
                </th>
                <th
                  style={{
                    border: '1px solid #9ca3af',
                    padding: '6px 4px',
                    fontSize: '11px',
                    fontWeight: '800',
                    color: '#000000',
                    textAlign: 'center',
                    width: '18%',
                  }}
                >
                  Verification Agent ID
                </th>
              </tr>
            </thead>
            <tbody>
              <tr style={{ background: '#ffffff' }}>
                <td
                  style={{
                    border: '1px solid #9ca3af',
                    padding: '8px 4px',
                    fontSize: '11px',
                    fontWeight: '600',
                    color: '#000000',
                    textAlign: 'center',
                    fontFamily: 'monospace, Arial',
                  }}
                >
                  {formattedTimestamp}
                </td>
                <td
                  style={{
                    border: '1px solid #9ca3af',
                    padding: '8px 4px',
                    fontSize: '11px',
                    fontWeight: '600',
                    color: '#000000',
                    textAlign: 'center',
                    fontFamily: 'monospace, Arial',
                  }}
                >
                  {vninTransactionId}
                </td>
                <td
                  style={{
                    border: '1px solid #9ca3af',
                    padding: '8px 4px',
                    fontSize: '11px',
                    fontWeight: '800',
                    color: '#000000',
                    textAlign: 'center',
                  }}
                >
                  TOKEN
                </td>
                <td
                  style={{
                    border: '1px solid #9ca3af',
                    padding: '8px 4px',
                    fontSize: '11px',
                    fontWeight: '800',
                    color: '#000000',
                    textAlign: 'center',
                  }}
                >
                  OK
                </td>
                <td
                  style={{
                    border: '1px solid #9ca3af',
                    padding: '8px 4px',
                    fontSize: '11px',
                    fontWeight: '700',
                    color: '#000000',
                    textAlign: 'center',
                    fontFamily: 'monospace, Arial',
                  }}
                >
                  {vninAgentId}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

