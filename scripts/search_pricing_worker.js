const fs = require('fs');
const content = fs.readFileSync('C:/Users/REG/Downloads/nimc_project (2)/nimc_project/src/index.js', 'utf8');

const lines = content.split('\n');
lines.forEach((line, i) => {
  if (line.includes('150') || line.includes('350') || line.includes('750') || line.includes('isAgent') || line.includes('isAdmin') || line.includes('pricing') || line.includes('cost')) {
    if (line.includes('role') || line.includes('admin') || line.includes('personalization') || line.includes('ipe') || line.includes('validation')) {
      console.log(`${i+1}: ${line.trim()}`);
    }
  }
});

