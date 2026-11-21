const fs = require('fs');

// Read the clean AgeVerify HTML structure
const baseHtml = fs.readFileSync('scripts/clean_ageverify_structure.html', 'utf8');

// Check what html2pdf or puppeteer/canvas can render
console.log('Clean AgeVerify structure length:', baseHtml.length);
console.log('Contains /slip/p2.png:', baseHtml.includes('/slip/p2.png'));
console.log('Contains html2pdf:', baseHtml.includes('html2pdf'));

