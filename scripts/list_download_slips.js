const fs = require('fs');
const path = require('path');

const dlDir = 'C:\\Users\\REG\\Downloads';
try {
  const files = fs.readdirSync(dlDir);
  const matching = files.filter(f => /slip|ageverify|personalization|premium|standard|regular/i.test(f));
  console.log('Matching files in Downloads:');
  matching.forEach(f => {
    try {
      const st = fs.statSync(path.join(dlDir, f));
      console.log(`${f} (${st.size} bytes, modified: ${st.mtime.toISOString()})`);
    } catch (e) {}
  });
} catch (e) {
  console.error(e.message);
}

