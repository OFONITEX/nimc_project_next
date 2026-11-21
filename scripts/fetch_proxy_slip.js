const https = require('https');
const fs = require('fs');

const url = 'https://myninverify.com/api/download-pdf?url=https%3A%2F%2Fageverify.com.ng%2Fapi%2Fv2%2Fdownload_personalization_slip.php%3Ftoken%3Da5cc87a4599727a43fd27ceefcdbe1552b74de4323dc6f14';

https.get(url, (res) => {
  console.log('Status:', res.statusCode);
  console.log('Headers:', res.headers);
  const chunks = [];
  res.on('data', chunk => chunks.push(chunk));
  res.on('end', () => {
    const buf = Buffer.concat(chunks);
    console.log('Total bytes:', buf.length);
    fs.writeFileSync('scripts/downloaded_proxy_slip.html', buf);
    console.log('Saved to scripts/downloaded_proxy_slip.html');
    console.log('First 500 chars:', buf.slice(0, 500).toString('utf8'));
  });
}).on('error', console.error);

