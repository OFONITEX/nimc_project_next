const fs = require('fs');

const content = fs.readFileSync('scripts/downloaded_proxy_slip.html', 'utf8');

// Strip out base64 image strings to make the HTML structure easily readable
const cleaned = content.replace(/data:image\/[a-zA-Z]+;base64,[^"']+/g, '[BASE64_IMAGE]');
fs.writeFileSync('scripts/clean_ageverify_structure.html', cleaned);
console.log('Cleaned length:', cleaned.length);
console.log(cleaned);

