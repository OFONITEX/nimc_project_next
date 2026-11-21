const fs = require('fs');
const path = require('path');

// We have the downloaded Standard Slip HTML in scripts/downloaded_proxy_slip.html
// Let's verify what happens if we inspect the exact CSS rules
const html = fs.readFileSync('scripts/downloaded_proxy_slip.html', 'utf8');

// Check font face
console.log('Font face present:', html.includes('OCR-B 10 BT'));
console.log('Background img present:', html.includes('/slip/p2.png'));
console.log('QR Code present:', html.includes('barcode-container'));

