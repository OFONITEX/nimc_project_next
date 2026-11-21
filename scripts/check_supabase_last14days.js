const https = require('https');

const sbUrl = 'https://ynljwateongqgbgfzpkg.supabase.co';
const sbKey = 'process.env.SUPABASE_SERVICE_ROLE_KEY';

function getRecords() {
  const url = `${sbUrl}/rest/v1/verification_history?service_type=ilike.*personalization*&order=created_at.desc&limit=10`;
  
  https.get(url, {
    headers: {
      'apikey': sbKey,
      'Authorization': `Bearer ${sbKey}`,
      'Content-Type': 'application/json'
    }
  }, (res) => {
    let data = '';
    res.on('data', chunk => data += chunk);
    res.on('end', () => {
      try {
        const rows = JSON.parse(data);
        console.log(`Found ${rows.length} records:`);
        rows.forEach(r => {
          console.log({
            id: r.id,
            date: r.created_at,
            tracking: r.query_value,
            ref: r.reference,
            status: r.status,
            name: `${r.last_name || ''} ${r.first_name || ''} ${r.middle_name || ''}`.trim(),
            reply: (r.reply || '').slice(0, 100),
            download_url: r.download_url
          });
        });
      } catch (e) {
        console.error(e.message, data.slice(0, 200));
      }
    });
  }).on('error', console.error);
}

getRecords();

