const fs = require('fs');
const path = require('path');

const dlDir = 'C:\\Users\\REG\\Downloads';
try {
  const files = fs.readdirSync(dlDir);
  const now = new Date();
  const pdfs = [];
  
  files.forEach(f => {
    if (f.endsWith('.pdf')) {
      try {
        const full = path.join(dlDir, f);
        const st = fs.statSync(full);
        const ageDays = (now - st.mtime) / (1000 * 60 * 60 * 24);
        if (ageDays <= 30) {
          pdfs.push({ name: f, size: st.size, mtime: st.mtime.toISOString(), daysAgo: ageDays.toFixed(1) });
        }
      } catch (e) {}
    }
  });
  
  pdfs.sort((a, b) => new Date(b.mtime) - new Date(a.mtime));
  console.log(JSON.stringify(pdfs, null, 2));
} catch (e) {
  console.error(e.message);
}

