const fs = require('fs');

['public/slip/p1.png', 'public/slip/p2.png', 'public/slip/p3.png', 'public/slip/p111.png'].forEach(f => {
  if (fs.existsSync(f)) {
    const buf = fs.readFileSync(f);
    // Read PNG width & height from IHDR chunk (bytes 16-23)
    const width = buf.readUInt32BE(16);
    const height = buf.readUInt32BE(20);
    console.log(`${f}: ${width}x${height}, size: ${buf.length} bytes`);
  }
});

