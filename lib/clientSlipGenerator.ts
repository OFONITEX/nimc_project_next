/**
 * lib/clientSlipGenerator.ts
 * [PROTECTED / LOCKED — guarded by scripts/verify-slip-layout.js]
 * Do NOT modify [data-mnv-client-slip-root], <p> 1em margins, Premium/Standard coordinates,
 * OCR-B 10 BT font waits, or scale: 3 unless explicitly instructed by the user.
 *
 * Authentic Client-Side PDF Slip Generator for NIMC Personalization & Verification.
 * Reproduces the exact client-side slips from AgeVerify's personalization result panel:
 *   - PREMIUM SLIP: Authentic Improved Digital NIN Slip (using /slip/p111.png)
 *   - STANDARD SLIP: Official NIMC Standard Wallet ID-1 Card (using /slip/p2.png)
 *   - REGULAR SLIP: Official A4 NIMC Enrollment Slip (NINS) (using /slip/p3.png)
 * Powered by AgeVerify's native HTML & CSS layout with OCR-B 10 BT typography,
 * dynamic QR codes, diagonal watermark security NIN repetition, and html2pdf.js.
 * ZERO API fees, ZERO upstream charges.
 */

import QRCode from 'qrcode';

export interface CitizenDetails {
  trackingId: string;
  nin?: string;
  firstName?: string;
  middleName?: string;
  lastName?: string;
  fullName?: string;
  dateOfBirth?: string;
  gender?: string;
  photoData?: string;
  address?: string;
  lga?: string;
  state?: string;
  serviceType?: string;
  reply?: string;
}

export interface GenerateSlipOptions {
  citizen: CitizenDetails;
  slipType?: 'PREMIUM' | 'STANDARD' | 'REGULAR';
  fileName?: string;
  onStatusChange?: (msg: string) => void;
}

/**
 * Determines the single selected slip type submitted for a personalization record
 */
export function getSelectedSlipType(record: any): 'PREMIUM' | 'STANDARD' | 'REGULAR' {
  if (!record) return 'PREMIUM';
  const st = String(
    record.slip_type ||
    record.service_type ||
    record.format ||
    record.category ||
    record.type ||
    ''
  ).toLowerCase();

  if (st.includes('regular') || st.includes('nins') || st.includes('v1_standard')) {
    return 'REGULAR';
  }
  if (st.includes('standard') || st.includes('plastic') || st.includes('card')) {
    return 'STANDARD';
  }
  return 'PREMIUM';
}

/**
 * Normalizes any gender representation to strictly 'M' or 'F' (or '-' if undetermined)
 */
export function normalizeGender(val: any): string {
  if (!val) return '-';
  const str = String(val).trim().toUpperCase();
  if (str === 'M' || str === 'MALE' || str.startsWith('M')) return 'M';
  if (str === 'F' || str === 'FEMALE' || str.startsWith('F')) return 'F';
  if (str === '-' || str === '—' || str === 'UNDEFINED' || str === 'NULL') return '-';
  return str;
}

/**
 * Normalizes photo string into a valid Data URI or safe URL
 */
export function cleanPhotoSrc(val: any): string {
  if (!val || typeof val !== 'string') return '';
  const trimmed = val.trim();
  if (!trimmed || trimmed === 'null' || trimmed === 'undefined' || trimmed === '—') return '';
  if (trimmed.startsWith('data:image/')) return trimmed;
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) return trimmed;
  if (trimmed.startsWith('/img/') || trimmed.startsWith('/slip/')) return trimmed;
  const cleanB64 = trimmed.replace(/[\r\n\s"']/g, '');
  if (cleanB64.startsWith('iVBOR')) return `data:image/png;base64,${cleanB64}`;
  return `data:image/jpeg;base64,${cleanB64}`;
}

/**
 * Extracts citizen details from database records, fallback columns, and reply text.
 */
export function extractCitizenDetails(row: any): CitizenDetails {
  if (!row) {
    return { trackingId: 'NIMC' };
  }

  const reply = String(row.reply || '');

  // 1. Extract NIN
  let nin = row.nin || row.idNumber || row.id_number ? String(row.nin || row.idNumber || row.id_number).trim() : '';
  if (!nin) {
    const m = reply.match(/NIN[:\s]+(\d{11})/i) || reply.match(/\b(\d{11})\b/);
    if (m) nin = m[1];
  }

  // 2. Extract Names
  let firstName = row.first_name || row.firstName ? String(row.first_name || row.firstName).trim() : '';
  let middleName = row.middle_name || row.middleName ? String(row.middle_name || row.middleName).trim() : '';
  let lastName = row.last_name || row.lastName ? String(row.last_name || row.lastName).trim() : '';

  if (!firstName && !lastName) {
    const nameMatch = reply.match(/Name[:\s]+([^|;\n\r]+)/i);
    if (nameMatch) {
      const parts = nameMatch[1].trim().split(/\s+/).filter(Boolean);
      if (parts.length === 1) {
        lastName = parts[0];
      } else if (parts.length === 2) {
        lastName = parts[0];
        firstName = parts[1];
      } else if (parts.length >= 3) {
        lastName = parts[0];
        firstName = parts[1];
        middleName = parts.slice(2).join(' ');
      }
    }
  }

  // 3. Extract DOB
  let dob = row.date_of_birth || row.dateOfBirth || row.dob ? String(row.date_of_birth || row.dateOfBirth || row.dob).trim() : '';
  if (!dob) {
    const dobMatch = reply.match(/DOB[:\s]+([0-9\-\/]+)/i) || reply.match(/Birth[:\s]+([0-9\-\/]+)/i);
    if (dobMatch) dob = dobMatch[1].trim();
  }

  // 4. Extract Gender (Strictly mapped: 'M' for male, 'F' for female)
  let rawGender = String(
    row.gender ||
    row.sex ||
    row.Gender ||
    row.Sex ||
    row.data?.gender ||
    row.data?.sex ||
    row.citizenData?.gender ||
    row.citizenData?.sex ||
    ''
  ).trim().toUpperCase();

  if (!rawGender || rawGender === '—' || rawGender === '-' || rawGender === 'UNDEFINED' || rawGender === 'NULL') {
    const gMatch = reply.match(/(?:gender|sex)\s*[:=]\s*["']?(female|male|f|m)\b/i) ||
                  reply.match(/"(?:gender|sex)"\s*:\s*"([^"]+)"/i) ||
                  reply.match(/\b(female|male)\b/i);
    if (gMatch) {
      rawGender = (gMatch[1] || '').trim().toUpperCase();
    }
  }

  const gender = normalizeGender(rawGender);

  // 5. Extract Photo Data
  const photoData = row.photo_data || row.photo || row.image || row.data?.photo || '';

  const trackingId = row.query_value || row.reference || row.tracking_id || row.trackingId || 'NIMC';
  const fullName = [lastName, firstName, middleName].filter(Boolean).join(' ') || row.full_name || 'VERIFIED CITIZEN';

  return {
    trackingId,
    nin,
    firstName,
    middleName,
    lastName,
    fullName,
    dateOfBirth: dob,
    gender: gender !== '-' ? gender : '—',
    photoData,
    address: row.address || '',
    lga: row.lga || '',
    state: row.state || '',
    serviceType: row.service_type || '',
    reply,
  };
}

/**
 * Format NIN into official spaced 4-3-4 pattern: 4507 834 4551
 */
export function formatSpacedNin(rawNin: string): string {
  const digits = String(rawNin || '').replace(/\D/g, '');
  if (digits.length === 11) {
    return `${digits.slice(0, 4)} ${digits.slice(4, 7)} ${digits.slice(7, 11)}`;
  }
  return rawNin || '—';
}

/**
 * Format Date of Birth to standard NIMC format: DD-MM-YYYY or DD MMM YYYY
 */
export function formatDobToNimc(rawDob: string): string {
  if (!rawDob || rawDob === '—') return '—';
  const clean = rawDob.trim().replace(/\//g, '-');
  const parts = clean.split('-');

  if (parts.length === 3) {
    if (parts[0].length === 4) {
      // YYYY-MM-DD -> DD-MM-YYYY
      return `${parts[2].padStart(2, '0')}-${parts[1].padStart(2, '0')}-${parts[0]}`;
    }
    if (parts[2].length === 4) {
      return `${parts[0].padStart(2, '0')}-${parts[1].padStart(2, '0')}-${parts[2]}`;
    }
  }
  return rawDob.toUpperCase();
}

/**
 * Formats current date for NIMC issue date header: e.g. 16 NOV 2026
 */
export function getFormattedIssueDate(): string {
  const d = new Date();
  const months = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
  const day = String(d.getDate()).padStart(2, '0');
  const month = months[d.getMonth()];
  const year = d.getFullYear();
  return `${day} ${month} ${year}`;
}

/**
 * Injects OCR-B 10 BT font into document head
 */
function ensureOcrFont() {
  if (typeof document === 'undefined') return;
  if (document.getElementById('ocr-b-font-style')) return;
  const style = document.createElement('style');
  style.id = 'ocr-b-font-style';
  style.textContent = `
    @font-face {
      font-family: "OCR-B 10 BT";
      src: url("https://fonts.cdnfonts.com/s/14160/OCR-b___.woff") format("woff");
    }
  `;
  document.head.appendChild(style);
}

/**
 * Cache for background images converted to base64 Data URLs to prevent CORS issues in canvas
 */
const bgImageCache: Record<string, string> = {};

async function getBase64ImageSrc(url: string): Promise<string> {
  if (bgImageCache[url]) return bgImageCache[url];
  try {
    const res = await fetch(url);
    if (res.ok) {
      const blob = await res.blob();
      const dataUrl = await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(reader.result as string);
        reader.onerror = () => resolve(url);
        reader.readAsDataURL(blob);
      });
      bgImageCache[url] = dataUrl;
      return dataUrl;
    }
  } catch (e) {
    console.warn(`Preload ${url} warning:`, e);
  }
  return url;
}

/**
 * Dynamically loads html2pdf.js bundle from CDN
 */
export async function loadHtml2pdf(): Promise<any> {
  if (typeof window === 'undefined') return null;
  if ((window as any).html2pdf) return (window as any).html2pdf;

  return new Promise((resolve, reject) => {
    const existing = document.querySelector('script[src*="html2pdf"]');
    if (existing) {
      existing.addEventListener('load', () => resolve((window as any).html2pdf));
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.10.1/html2pdf.bundle.min.js';
    script.async = true;
    script.onload = () => {
      if ((window as any).html2pdf) resolve((window as any).html2pdf);
      else reject(new Error('html2pdf loaded but window.html2pdf is not defined'));
    };
    script.onerror = () => reject(new Error('Failed to load html2pdf script'));
    document.head.appendChild(script);
  });
}

/**
 * Fallback loader for html2canvas & jsPDF in case html2pdf fails
 */
async function loadHtml2CanvasFallback(): Promise<any> {
  if (typeof window === 'undefined') return null;
  if ((window as any).html2canvas) return (window as any).html2canvas;
  try {
    const mod = await import('html2canvas');
    return (mod as any).default || mod;
  } catch (e) {
    return null;
  }
}

async function loadJsPdfFallback(): Promise<any> {
  if (typeof window === 'undefined') return null;
  if ((window as any).jspdf?.jsPDF || (window as any).jsPDF) {
    return (window as any).jspdf?.jsPDF || (window as any).jsPDF;
  }
  try {
    const mod = await import('jspdf');
    return (mod as any).jsPDF || (mod as any).default?.jsPDF || (mod as any).default;
  } catch (e) {
    return null;
  }
}

/**
 * Builds the exact AgeVerify HTML markup for Premium, Standard, and Regular slips
 * Matching AgeVerify's native layout, typography, and dimensions pixel-for-pixel.
 */
async function buildAgeVerifySlipHtml(
  citizen: CitizenDetails,
  slipType: 'PREMIUM' | 'STANDARD' | 'REGULAR'
): Promise<string> {
  ensureOcrFont();

  const rawNin = String(citizen.nin || '').replace(/\D/g, '') || '00000000000';
  const spacedNin = formatSpacedNin(rawNin);
  const lastName = (citizen.lastName || '').trim().toUpperCase() || '—';
  const firstName = (citizen.firstName || '').trim().toUpperCase();
  const middleName = (citizen.middleName || '').trim().toUpperCase();
  const givenNames = [firstName, middleName].filter(Boolean).join(', ') || '—';
  const dob = formatDobToNimc(citizen.dateOfBirth || '') || '—';
  const gender = normalizeGender(citizen.gender);
  const issueDate = getFormattedIssueDate();
  const trackingId = citizen.trackingId || 'NIMC';

  // Photo Source
  const rawPhoto = cleanPhotoSrc(citizen.photoData);
  const photoTag = rawPhoto
    ? `<img src="${rawPhoto}" style="width:100%; height:100%; object-fit:cover; display:block;" alt="Photo" />`
    : `<div class="no-photo" style="width:100%; height:100%; display:flex; align-items:center; justify-content:center; background:#e2e8f0; font-family:'OCR-B 10 BT', monospace; font-size:10px; font-weight:bold; color:#475569; text-align:center;">No Photo<br/>Available</div>`;

  // QR Code Payload (encodes official NIMC verification payload matching AgeVerify)
  const qrPayload = `https://nimc.gov.ng/verify?nin=${encodeURIComponent(rawNin)}&tracking=${encodeURIComponent(trackingId)}&name=${encodeURIComponent(lastName + ' ' + firstName)}`;
  let qrCodeDataUrl = '';
  try {
    qrCodeDataUrl = await QRCode.toDataURL(qrPayload, {
      width: 330,
      margin: 1,
      color: { dark: '#000000', light: '#ffffff' },
      errorCorrectionLevel: 'M',
    });
  } catch (e) {
    console.warn('QR code generation error:', e);
  }

  // 1. REGULAR SLIP: Official A4 NIMC Enrollment Slip (NINS)
  if (slipType === 'REGULAR') {
    const bgSrc = await getBase64ImageSrc('/slip/p3.png');
    return `
      <div id="pdf-wrapper" style="width: 210mm; margin: 0 auto; background: #fff;">
        <div class="slip-container" style="width: 210mm; height: 297mm; margin: 0 auto; position: relative; overflow: hidden; background: #fff; font-family: 'Helvetica', Arial, sans-serif;">
          <img src="${bgSrc}" alt="Regular Slip" class="background-image" style="width: 100%; position: absolute; top: 0; left: 0; z-index: 1; display: block;" />
          
          <!-- Table Overlay matching NIMC NINS Format -->
          <div style="position: absolute; top: 110px; left: 20mm; width: 170mm; z-index: 2; font-size: 13px; color: #111;">
            <div style="display: flex; border: 1.5px solid #333; background: #fff;">
              <div style="flex: 1; padding: 8px 12px; border-right: 1.5px solid #333;">
                <div style="margin-bottom: 8px;"><strong>Tracking ID:</strong> <span style="font-family: 'OCR-B 10 BT', monospace; font-weight: bold; margin-left: 6px;">${trackingId}</span></div>
                <div style="margin-bottom: 8px;"><strong>NIN:</strong> <span style="font-family: 'OCR-B 10 BT', monospace; font-size: 16px; font-weight: bold; margin-left: 6px; letter-spacing: 1px;">${rawNin}</span></div>
              </div>
              <div style="flex: 1.3; padding: 8px 12px; border-right: 1.5px solid #333;">
                <div style="margin-bottom: 6px;"><strong>Surname:</strong> <span style="font-family: 'OCR-B 10 BT', monospace; font-weight: bold; margin-left: 6px;">${lastName}</span></div>
                <div style="margin-bottom: 6px;"><strong>First Name:</strong> <span style="font-family: 'OCR-B 10 BT', monospace; font-weight: bold; margin-left: 6px;">${firstName || '—'}</span></div>
                <div style="margin-bottom: 6px;"><strong>Middle Name:</strong> <span style="font-family: 'OCR-B 10 BT', monospace; font-weight: bold; margin-left: 6px;">${middleName || '—'}</span></div>
                <div><strong>Gender:</strong> <span style="font-family: 'OCR-B 10 BT', monospace; font-weight: bold; margin-left: 6px;">${gender || '—'}</span></div>
              </div>
              <div style="flex: 1.2; padding: 8px 12px; border-right: 1.5px solid #333;">
                <div style="font-weight: bold; margin-bottom: 4px;">Address:</div>
                <div style="font-size: 11px; line-height: 1.4; color: #333;">
                  ${citizen.address || citizen.lga || citizen.state || 'NIGERIA'}
                </div>
              </div>
              <div style="width: 105px; height: 125px; padding: 4px; display: flex; align-items: center; justify-content: center; background: #fafafa;">
                ${photoTag}
              </div>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  // 2. PREMIUM SLIP: Authentic Improved Digital NIN Slip
  // Background: /slip/p111.png (1978 x 1754, folded dual-card layout)
  if (slipType === 'PREMIUM') {
    const bgSrc = await getBase64ImageSrc('/slip/p111.png');

    return `
      <div id="pdf-wrapper" style="width: 210mm; margin: 0 auto; background: #fff; font-family: 'Helvetica', sans-serif; line-height: normal; color: #000;">
        <div class="slip-container" style="width: 210mm; height: 297mm; margin: 0 auto; position: relative; overflow: hidden; background: #fff; font-family: 'Helvetica', sans-serif; line-height: normal;">
          <!-- Authentic Background Template p111.png -->
          <img
            src="${bgSrc}"
            alt="Premium Slip"
            class="background-image"
            style="width: 100%; top: 0; left: 0; z-index: 1; display: block;"
          />

          <!-- Photo Container (exact AgeVerify placement: top 252px, 85x100) -->
          <div class="photo-container" style="position: absolute; top: 252px; left: 477px; transform: translateX(-240px); width: 85px; height: 100px; z-index: 2; overflow: hidden;">
            ${photoTag}
          </div>

          <!-- Barcode / QR Code Container -->
          <div class="barcode-container text-field" style="position: absolute; top: 205px; left: 53%; transform: translateX(100px); width: 110px; height: 110px; z-index: 2;">
            ${qrCodeDataUrl ? `<img src="${qrCodeDataUrl}" style="width: 100%; height: 100%; object-fit: cover; display: block;" alt="QR" />` : ''}
          </div>

          <!-- Surname (NOM) -->
          <div class="lastname text-field" style="position: absolute; font-family: 'OCR-B 10 BT', monospace, sans-serif; font-weight: 550; font-size: 12px; top: 250px; left: 413px; transform: translateX(-80px); text-transform: uppercase; z-index: 2; line-height: normal; color: #000;">
            <p style="margin: 1em 0; line-height: normal;">${lastName}</p>
          </div>

          <!-- Given Names (PRENOMS) -->
          <div class="firstname text-field" style="position: absolute; font-family: 'OCR-B 10 BT', monospace, sans-serif; font-weight: 550; font-size: 12px; top: 288px; left: 413px; transform: translateX(-80px); text-transform: uppercase; z-index: 2; line-height: normal; color: #000;">
            <p style="margin: 1em 0; line-height: normal;">${givenNames}</p>
          </div>

          <!-- Date of Birth -->
          <div class="dob text-field" style="position: absolute; font-family: 'OCR-B 10 BT', monospace, sans-serif; font-weight: 550; font-size: 12px; top: 326px; left: 413px; transform: translateX(-80px); z-index: 2; line-height: normal; color: #000;">
            <p style="margin: 1em 0; line-height: normal;">${dob}</p>
          </div>

          <!-- Sex / Sexe -->
          <div class="gender text-field" style="position: absolute; font-family: 'OCR-B 10 BT', monospace, sans-serif; font-weight: 550; font-size: 12px; top: 326px; left: 52.5%; transform: translateX(30px); z-index: 2; line-height: normal; color: #000;">
            <p style="margin: 1em 0; line-height: normal;">${gender === '-' || gender === '—' ? '' : gender}</p>
          </div>

          <!-- Issue Date -->
          <div class="issue-date text-field" style="position: absolute; font-family: 'OCR-B 10 BT', monospace, sans-serif; font-weight: 700; font-size: 15px; top: 345px; left: 48.5%; transform: translateX(150px); text-transform: uppercase; z-index: 2; line-height: normal; color: #000;">
            <p style="margin: 1em 0; line-height: normal;">${issueDate}</p>
          </div>

          <!-- Spaced NIN (Large OCR-B Digits inside white bottom band) -->
          <div class="nin" style="position: absolute; font-family: 'OCR-B 10 BT', monospace, sans-serif; font-weight: 700; font-size: 9px; top: 367px; left: 51%; transform: translateX(-120px); z-index: 2; line-height: normal;">
            <p id="formatted-text" style="margin: 1em 0; font-family: 'OCR-B 10 BT', monospace, sans-serif; font-size: 35px; font-weight: 400; color: #000; letter-spacing: 0; white-space: nowrap; line-height: normal;">
              ${spacedNin}
            </p>
          </div>

          <!-- Watermark NIN Repetitions (exact AgeVerify positions) -->
          <div class="r1" style="position: absolute; font-family: 'OCR-B 10 BT', monospace, sans-serif; font-weight: 500; font-size: 12px; top: 325px; left: 239px; padding: 10px; border-radius: 5px; transform: rotate(-32deg); color: #858882; z-index: 2; line-height: normal;">
            <p style="margin: 1em 0; line-height: normal;">${rawNin}</p>
          </div>
          <div class="r2" style="position: absolute; font-family: 'OCR-B 10 BT', monospace, sans-serif; font-weight: 500; font-size: 12px; top: 365px; left: 225px; padding: 10px; border-radius: 5px; transform: rotate(-34deg); color: #858882; z-index: 2; line-height: normal;">
            <p style="margin: 1em 0; line-height: normal;">${rawNin}</p>
          </div>
          <div class="r3" style="position: absolute; font-family: 'OCR-B 10 BT', monospace, sans-serif; font-weight: 500; font-size: 12px; top: 379px; right: 168px; padding: 10px; border-radius: 5px; transform: rotate(39deg); color: #858882; z-index: 2; line-height: normal;">
            <p style="margin: 1em 0; line-height: normal;">${rawNin}</p>
          </div>
          <div class="r4" style="position: absolute; font-family: 'OCR-B 10 BT', monospace, sans-serif; font-weight: 500; font-size: 12px; top: 305px; right: 167px; padding: 10px; border-radius: 5px; color: #858882; z-index: 2; line-height: normal;">
            <p style="margin: 1em 0; line-height: normal;">${rawNin}</p>
          </div>
        </div>
      </div>
    `;
  }

  // 3. STANDARD SLIP: Official NIMC Standard Wallet ID-1 Card
  // Background: /slip/p2.png (1978 x 1754)
  const bgSrc = await getBase64ImageSrc('/slip/p2.png');

  return `
    <div id="pdf-wrapper" style="width: 210mm; margin: 0 auto; background: #fff; font-family: 'Helvetica', sans-serif; line-height: normal; color: #000;">
      <div class="slip-container" style="width: 210mm; height: 297mm; margin: 0 auto; position: relative; overflow: hidden; background: #fff; font-family: 'Helvetica', sans-serif; line-height: normal;">
        <!-- Background Image -->
        <img
          src="${bgSrc}"
          alt="Standard Slip"
          class="background-image"
          style="width: 100%; top: 0; left: 0; z-index: 1; display: block;"
        />

        <!-- Photo Container -->
        <div class="photo-container" style="position: absolute; top: 252px; left: 465px; transform: translateX(-240px); width: 100px; height: 123px; z-index: 2; overflow: hidden;">
          ${photoTag}
        </div>

        <!-- Barcode / QR Code Container -->
        <div class="barcode-container text-field" style="position: absolute; top: 245px; left: 50%; transform: translateX(100px); width: 110px; height: 110px; z-index: 2;">
          ${qrCodeDataUrl ? `<img src="${qrCodeDataUrl}" style="width: 100%; height: 100%; object-fit: cover; display: block;" alt="QR" />` : ''}
        </div>

        <!-- Lastname (Surname) -->
        <div class="lastname text-field" style="position: absolute; font-family: 'OCR-B 10 BT', monospace, sans-serif; font-weight: 700; font-size: 12px; top: 250px; left: 410px; transform: translateX(-80px); z-index: 2; color: #000; line-height: normal;">
          <p style="margin: 1em 0; text-transform: uppercase; line-height: normal;">${lastName}</p>
        </div>

        <!-- Firstname & Middlename -->
        <div class="firstname text-field" style="position: absolute; font-family: 'OCR-B 10 BT', monospace, sans-serif; font-weight: 700; font-size: 12px; top: 288px; left: 410px; transform: translateX(-80px); z-index: 2; color: #000; line-height: normal;">
          <p style="margin: 1em 0; text-transform: uppercase; line-height: normal;">${givenNames}</p>
        </div>

        <!-- Date of Birth -->
        <div class="dob text-field" style="position: absolute; font-family: 'OCR-B 10 BT', monospace, sans-serif; font-weight: 700; font-size: 12px; top: 327px; left: 410px; transform: translateX(-80px); z-index: 2; color: #000; line-height: normal;">
          <p style="margin: 1em 0; line-height: normal;">${dob}</p>
        </div>

        <!-- Spaced NIN (Large OCR-B) -->
        <div class="nin" style="position: absolute; font-family: 'OCR-B 10 BT', monospace, sans-serif; font-weight: 700; font-size: 9px; top: 358px; left: 51%; transform: translateX(-120px); z-index: 2; line-height: normal;">
          <p id="formatted-text" style="margin: 1em 0; font-family: 'OCR-B 10 BT', monospace, sans-serif; font-size: 35px; letter-spacing: 0; white-space: nowrap; font-weight: 400; color: #000; line-height: normal;">
            ${spacedNin}
          </p>
        </div>

        <!-- Gender -->
        <div class="gender text-field" style="position: absolute; font-family: 'OCR-B 10 BT', monospace, sans-serif; font-weight: 700; font-size: 12px; top: 480px; left: 50%; transform: translateX(30px); z-index: 2; color: #000; line-height: normal;">
          <p style="margin: 1em 0; line-height: normal;">${gender === '-' || gender === '—' ? '' : gender}</p>
        </div>

        <!-- Issue Date -->
        <div class="issue-date text-field" style="position: absolute; font-family: 'OCR-B 10 BT', monospace, sans-serif; font-weight: 700; font-size: 9px; top: 510px; left: 50%; transform: translateX(150px); z-index: 2; color: #000; line-height: normal;">
          <p style="margin: 1em 0; line-height: normal;">${issueDate}</p>
        </div>

        <!-- Watermarks -->
        <div class="r1" style="position: absolute; font-family: 'OCR-B 10 BT', monospace, sans-serif; font-weight: 500; font-size: 12px; top: 339px; left: 242px; padding: 10px; border-radius: 5px; transform: rotate(-32deg); color: #858882; z-index: 2; line-height: normal;">
          <p style="margin: 1em 0; line-height: normal;">${rawNin}</p>
        </div>
        <div class="r2" style="position: absolute; font-family: 'OCR-B 10 BT', monospace, sans-serif; font-weight: 500; font-size: 12px; top: 365px; left: 225px; padding: 10px; border-radius: 5px; transform: rotate(-34deg); color: #858882; z-index: 2; line-height: normal;">
          <p style="margin: 1em 0; line-height: normal;">${rawNin}</p>
        </div>
        <div class="r3" style="position: absolute; font-family: 'OCR-B 10 BT', monospace, sans-serif; font-weight: 500; font-size: 12px; top: 370px; right: 162px; padding: 10px; border-radius: 5px; transform: rotate(39deg); color: #D3D3D3; z-index: 2; line-height: normal;">
          <p style="margin: 1em 0; line-height: normal;">${rawNin}</p>
        </div>
        <div class="r4" style="position: absolute; font-family: 'OCR-B 10 BT', monospace, sans-serif; font-weight: 500; font-size: 12px; top: 210px; right: 185px; padding: 10px; border-radius: 5px; color: #D3D3D3; transform: scale(-1, 1); z-index: 2; line-height: normal;">
          <p style="margin: 1em 0; line-height: normal;">${rawNin}</p>
        </div>
      </div>
    </div>
  `;
}

/**
 * Main export: Renders and triggers download of the authentic client-side PDF slip
 */
export async function generateClientSideSlipPdf(options: GenerateSlipOptions): Promise<void> {
  const { citizen, slipType = 'PREMIUM', fileName, onStatusChange } = options;

  if (typeof window === 'undefined') {
    throw new Error('Client-side PDF generation can only be executed in browser context.');
  }

  // Auto-fetch photo and details if missing from memory
  if ((!citizen.photoData || citizen.photoData === '—') && citizen.trackingId) {
    onStatusChange?.('Retrieving citizen portrait...');
    try {
      const resp = await fetch('/api/personalization-status', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tracking_id: citizen.trackingId }),
      });
      if (resp.ok) {
        const json = await resp.json();
        const d = json?.data;
        if (d) {
          if (d.photo) citizen.photoData = d.photo;
          if (!citizen.firstName && d.firstName) citizen.firstName = d.firstName;
          if (!citizen.lastName && d.lastName) citizen.lastName = d.lastName;
          if (!citizen.middleName && d.middleName) citizen.middleName = d.middleName;
          if (!citizen.dateOfBirth && d.dateOfBirth) citizen.dateOfBirth = d.dateOfBirth;
          if (!citizen.nin && (d.idNumber || d.nin)) citizen.nin = d.idNumber || d.nin;
          if ((!citizen.gender || citizen.gender === '-' || citizen.gender === '—') && (d.gender || d.sex)) {
            citizen.gender = normalizeGender(d.gender || d.sex);
          }
        }
      }
    } catch (e) {
      console.warn('Auto-fetch portrait warning:', e);
    }
  }

  onStatusChange?.('Preparing authentic slip layout...');

  const rawNin = String(citizen.nin || '').replace(/\D/g, '') || citizen.trackingId || 'NIMC';
  const resolvedFileName =
    fileName || `${rawNin}_${slipType.toLowerCase()}_slip.pdf`;

  // 1. Build the HTML string
  const slipHtml = await buildAgeVerifySlipHtml(citizen, slipType);

  // 2. Create offscreen container isolated from Tailwind Preflight resets.
  // Scoped via [data-mnv-client-slip-root] on #pdf-wrapper itself so rules KEEP matching
  // after html2pdf.js clones targetEl into document.body > .html2pdf__overlay > .html2pdf__container.
  const clientMountId = 'mnv-client-slip-' + Date.now();
  const wrapper = document.createElement('div');
  wrapper.id = 'client-slip-render-container';
  wrapper.style.position = 'fixed';
  wrapper.style.left = '-9999px';
  wrapper.style.top = '0';
  wrapper.style.width = '210mm';
  wrapper.style.background = '#ffffff';
  wrapper.style.color = '#000000';
  wrapper.style.fontFamily = "'Helvetica', sans-serif";
  wrapper.style.fontSize = '16px';
  wrapper.style.fontWeight = '400';
  wrapper.style.letterSpacing = 'normal';
  wrapper.style.lineHeight = 'normal';
  wrapper.style.textAlign = 'left';
  wrapper.style.zIndex = '-9999';
  wrapper.innerHTML = `<style>
    [data-mnv-client-slip-root="${clientMountId}"] {
      font-family: 'Helvetica', Arial, sans-serif;
      font-size: 16px;
      font-weight: 400;
      letter-spacing: normal;
      line-height: normal;
      color: #000000;
      text-align: left;
    }
    [data-mnv-client-slip-root="${clientMountId}"],
    [data-mnv-client-slip-root="${clientMountId}"] *,
    [data-mnv-client-slip-root="${clientMountId}"] *::before,
    [data-mnv-client-slip-root="${clientMountId}"] *::after {
      box-sizing: content-box;
      line-height: normal;
    }
    [data-mnv-client-slip-root="${clientMountId}"] p {
      display: block;
      margin-top: 1em;
      margin-bottom: 1em;
      margin-left: 0;
      margin-right: 0;
      line-height: normal;
    }
    [data-mnv-client-slip-root="${clientMountId}"] img {
      display: block;
      max-width: none;
    }
  </style>${slipHtml}`;
  document.body.appendChild(wrapper);

  const targetEl = (wrapper.querySelector('#pdf-wrapper') as HTMLElement) || wrapper;
  targetEl.setAttribute('data-mnv-client-slip-root', clientMountId);
  targetEl.style.fontFamily = "'Helvetica', Arial, sans-serif";
  targetEl.style.fontSize = '16px';
  targetEl.style.fontWeight = '400';
  targetEl.style.letterSpacing = 'normal';
  targetEl.style.lineHeight = 'normal';
  targetEl.style.textAlign = 'left';
  targetEl.style.color = '#000000';

  // Wait for OCR-B font & images before capturing
  try {
    if ((document as any).fonts) {
      await Promise.race([
        Promise.all([
          (document as any).fonts.load('400 35px "OCR-B 10 BT"'),
          (document as any).fonts.load('700 12px "OCR-B 10 BT"'),
          (document as any).fonts.ready,
        ]),
        new Promise((r) => setTimeout(r, 2500)),
      ]);
    }
  } catch {}

  // Allow browser time to settle layout metrics
  await new Promise((r) => setTimeout(r, 250));

  onStatusChange?.('Compiling authentic vector PDF...');

  try {
    // 3. Try native AgeVerify method via html2pdf.js
    const html2pdf = await loadHtml2pdf();
    if (html2pdf) {
      const widthMm = (targetEl.offsetWidth * 25.4) / 96 || 210;
      const heightMm = (targetEl.offsetHeight * 25.4) / 96 || 297;

      const opt = {
        margin: 0,
        filename: resolvedFileName,
        image: { type: 'jpeg', quality: 0.98 },
        html2canvas: {
          scale: 3,
          useCORS: true,
          allowTaint: false,
          logging: false,
          backgroundColor: '#ffffff',
          height: targetEl.scrollHeight,
          windowHeight: targetEl.scrollHeight,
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

      await html2pdf().from(targetEl).set(opt).save();
      onStatusChange?.('Download complete!');
      return;
    }
  } catch (html2pdfErr) {
    console.warn('html2pdf execution fallback:', html2pdfErr);
  }

  // 4. Fallback using bundled html2canvas + jsPDF if html2pdf was unavailable
  try {
    const html2canvas = await loadHtml2CanvasFallback();
    const JsPdfClass = await loadJsPdfFallback();

    if (!html2canvas || !JsPdfClass) {
      throw new Error('PDF generation libraries could not be loaded.');
    }

    const canvas = await html2canvas(targetEl, {
      scale: 3,
      useCORS: true,
      allowTaint: true,
      backgroundColor: '#ffffff',
      logging: false,
    });

    const imgData = canvas.toDataURL('image/jpeg', 0.98);
    const pdf = new JsPdfClass({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
    });

    pdf.addImage(imgData, 'JPEG', 0, 0, 210, 297);
    pdf.save(resolvedFileName);
    onStatusChange?.('Download complete!');
  } finally {
    // Cleanup offscreen element
    if (wrapper.parentNode) {
      wrapper.parentNode.removeChild(wrapper);
    }
  }
}
