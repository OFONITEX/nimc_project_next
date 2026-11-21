const https = require('https');
const fs = require('fs');

const url = 'https://myninverify.com/api/download-pdf?url=https%3A%2F%2Fageverify.com.ng%2Fapi%2Fv2%2Fdownload_personalization_slip.php%3Ftoken%3D27bc1e9ea7efd7b21a8401ef7c4f19f1b2f627e1d517c132';

https.get(url, (res) => {
  console.log('Status:', res.statusCode);
  const chunks = [];
  res.on('data', chunk => chunks.push(chunk));
  res.on('end', () => {
    const buf = Buffer.concat(chunks);
    console.log('Total bytes:', buf.length);
    fs.writeFileSync('scripts/premium_proxy_slip.html', buf);
    console.log('Saved to scripts/premium_proxy_slip.html');
    const cleaned = buf.toString('utf8').replace(/data:image\/[a-zA-Z]+;base64,[^"']+/g, '[BASE64_IMAGE]');
    fs.writeFileSync('scripts/clean_premium_structure.html', cleaned);
    console.log('Saved to scripts/clean_premium_structure.html');
  });
}).on('error', console.error);

