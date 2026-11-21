const https = require('https');

async function testFetch(url) {
  return new Promise((resolve, reject) => {
    https.get(url, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        resolve({ status: res.statusCode, length: data.length, body: data.slice(0, 1500) });
      });
    }).on('error', reject);
  });
}

async function run() {
  const token = '27bc1e9ea7efd7b21a8401ef7c4f19f1b2f627e1d517c132';
  const urls = [
    `https://ageverify.com.ng/api/v2/download_personalization_slip.php?token=${token}`,
    `https://ageverify.com.ng/api/v2/download_personalization_slip.php?token=${token}&slip_type=standard`,
    `https://ageverify.com.ng/api/v2/download_personalization_slip.php?token=${token}&slip_type=regular`,
    `https://ageverify.com.ng/api/v2/download_personalization_slip.php?token=${token}&type=standard`,
    `https://ageverify.com.ng/api/v2/download_personalization_slip.php?token=${token}&type=regular`
  ];

  for (const u of urls) {
    console.log('\n================================');
    console.log('Testing:', u);
    try {
      const res = await testFetch(u);
      console.log('Status:', res.status, 'Length:', res.length);
      // Check title tag or slip type inside html
      const titleMatch = res.body.match(/<title>([^<]+)<\/title>/i);
      console.log('Title:', titleMatch ? titleMatch[1] : 'none');
      const filenameMatch = res.body.match(/filename:\s*["']([^"']+)["']/i);
      console.log('Filename in script:', filenameMatch ? filenameMatch[1] : 'none');
    } catch (e) {
      console.error('Error:', e.message);
    }
  }
}

run();

