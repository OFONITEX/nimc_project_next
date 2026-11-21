const fs = require('fs');
const content = fs.readFileSync('scripts/clean_ageverify_structure.html', 'utf8');
const sIdx = content.indexOf('<div class="slip-container">');
const eIdx = content.indexOf('<script');
console.log(content.substring(sIdx, eIdx));

