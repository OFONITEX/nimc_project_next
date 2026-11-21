const https = require('https');

const urls = [
  'https://myninverify.com/personalization/',
  'https://myninverify.com/slip/p1.png',
  'https://myninverify.com/slip/p2.png',
  'https://myninverify.com/slip/p3.png'
];

async function checkUrl(u) {
  return new Promise((resolve) => {
    https.get(u, (res) => {
      console.log(u, '=> Status:', res.statusCode, 'Type:', res.headers['content-type'], 'Len:', res.headers['content-length']);
      res.resume();
      resolve(res.statusCode);
    }).on('error', (e) => {
      console.error(u, '=> Error:', e.message);
      resolve(null);
    });
  });
}

async function run() {
  for (const u of urls) {
    await checkUrl(u);
  }
}

run();

