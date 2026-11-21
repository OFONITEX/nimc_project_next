const https = require('https');
const fs = require('fs');
const path = require('path');

const files = [
  { url: 'https://ageverify.com.ng/slip/p1.png', name: 'p1.png' },
  { url: 'https://ageverify.com.ng/slip/p2.png', name: 'p2.png' },
  { url: 'https://ageverify.com.ng/slip/p3.png', name: 'p3.png' }
];

async function downloadFile(url, dest) {
  return new Promise((resolve, reject) => {
    const file = fs.createWriteStream(dest);
    https.get(url, (res) => {
      if (res.statusCode !== 200) {
        return reject(new Error(`Failed with status ${res.statusCode}`));
      }
      res.pipe(file);
      file.on('finish', () => {
        file.close(() => {
          console.log(`Saved ${dest} (${fs.statSync(dest).size} bytes)`);
          resolve();
        });
      });
    }).on('error', (err) => {
      fs.unlink(dest, () => {});
      reject(err);
    });
  });
}

async function main() {
  const targets = [
    'public/slip',
    '../nimc_project/public/slip'
  ];

  for (const t of targets) {
    if (!fs.existsSync(t)) {
      fs.mkdirSync(t, { recursive: true });
    }
  }

  for (const item of files) {
    for (const targetDir of targets) {
      const dest = path.join(targetDir, item.name);
      if (!fs.existsSync(dest) || fs.statSync(dest).size === 0) {
        console.log(`Downloading ${item.url} -> ${dest}...`);
        await downloadFile(item.url, dest);
      } else {
        console.log(`Already exists: ${dest} (${fs.statSync(dest).size} bytes)`);
      }
    }
  }
}

main().catch(console.error);

