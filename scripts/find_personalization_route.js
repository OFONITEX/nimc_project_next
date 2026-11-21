const fs = require('fs');
const content = fs.readFileSync('../nimc_project/src/index.js', 'utf8');
const lines = content.split('\n');
lines.forEach((l, i) => {
  if (l.includes('/api/personalization"') || (l.includes('service_type') && l.includes('personalization'))) {
    console.log((i+1) + ': ' + l.trim().slice(0, 120));
  }
});

