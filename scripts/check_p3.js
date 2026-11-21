const fs = require('fs');
const p3 = fs.readFileSync('public/slip/p3.png');
console.log('p3.png size:', p3.length);
// Check if p3.png has text or if it is the frame
console.log('p3 exists and has bytes:', p3.length > 0);

