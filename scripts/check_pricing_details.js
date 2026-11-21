const fs = require('fs');
const content = fs.readFileSync('C:/Users/REG/Downloads/nimc_project (2)/nimc_project/src/index.js', 'utf8');

const lines = content.split('\n');

function printRange(title, start, end) {
  console.log(`\n================== ${title} (Lines ${start}-${end}) ==================`);
  for (let i = start - 1; i < end; i++) {
    console.log(`${i + 1}: ${lines[i]}`);
  }
}

// 1. Validation pricing (around 2920)
printRange('Validation Pricing', 2915, 2940);

// 2. Personalization pricing (around 3490)
printRange('Personalization Pricing', 3490, 3520);

// 3. IPE pricing (around 3830)
printRange('IPE Pricing', 3830, 3860);

