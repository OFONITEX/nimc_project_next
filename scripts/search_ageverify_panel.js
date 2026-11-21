const fs = require('fs');
const path = require('path');

const searchTerms = ['download_personalization_slip', 'ageverify.com.ng', 'Standard Slip', 'Regular Slip', 'Premium Slip'];

function checkFile(p) {
  try {
    const content = fs.readFileSync(p, 'utf8');
    for (const term of searchTerms) {
      if (content.includes(term)) {
        console.log(`Found "${term}" in: ${p}`);
        // print snippet
        const idx = content.indexOf(term);
        console.log(content.substring(Math.max(0, idx - 100), Math.min(content.length, idx + 200)));
        console.log('---');
        break;
      }
    }
  } catch (e) {}
}

const dirs = [
  'C:\\Users\\REG\\Downloads',
  'C:\\Users\\REG\\Downloads\\nimc_project (2)'
];

dirs.forEach(d => {
  try {
    const list = fs.readdirSync(d);
    list.forEach(f => {
      if (f.endsWith('.html') || f.endsWith('.js') || f.endsWith('.php') || f.endsWith('.txt') || f.endsWith('.json')) {
        checkFile(path.join(d, f));
      }
    });
  } catch (e) {}
});

