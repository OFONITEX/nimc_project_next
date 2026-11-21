const fs = require('fs');
const files = [];
function walk(dir) {
  for (const f of fs.readdirSync(dir)) {
    const p = dir + '/' + f;
    if (fs.statSync(p).isDirectory()) {
      if (f !== 'node_modules' && f !== '.next' && f !== '.git') walk(p);
    } else if (f.endsWith('.tsx') || f.endsWith('.ts')) {
      files.push(p);
    }
  }
}
walk('.');

const matches = [];
for (const f of files) {
  const c = fs.readFileSync(f, 'utf8');
  const m = c.match(/fetch\(['"`]\/api\/[^'"`]+/g);
  if (m) matches.push({ file: f, calls: m });
}
console.log(JSON.stringify(matches, null, 2));

