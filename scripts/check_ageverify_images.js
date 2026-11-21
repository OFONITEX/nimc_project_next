const https = require('https');

const list = [
  'https://ageverify.com.ng/slip/p1.png',
  'https://ageverify.com.ng/slip/p2.png',
  'https://ageverify.com.ng/slip/p3.png',
  'https://ageverify.com.ng/slip/p111.png',
  'https://ageverify.com.ng/slip/regular.png',
  'https://ageverify.com.ng/slip/standard.png',
  'https://ageverify.com.ng/slip/premium.png'
];

async function check(url) {
  return new Promise((resolve) => {
    const req = https.request(url, { method: 'HEAD' }, (res) => {
      console.log(url, '=> Status:', res.statusCode, 'Length:', res.headers['content-length']);
      resolve(res.statusCode);
    });
    req.on('error', (e) => {
      console.log(url, '=> Error:', e.message);
      resolve(null);
    });
    req.end();
  });
}

async function run() {
  for (const u of list) {
    await check(u);
  }
}

run();

