// Query Supabase for Personalizations done on 4th November, 2026
const SUPABASE_URL = 'https://ynljwateongqgbgfzpkg.supabase.co';

// Find key from index.js
const fs = require('fs');
let serviceKey = '';
try {
  const idx = fs.readFileSync('C:/Users/REG/Downloads/nimc_project (2)/nimc_project/src/index.js', 'utf8');
  const m = idx.match(/SUPABASE_SERVICE_ROLE_KEY[^\n'"]*['"]([^'"]+)['"]/i) ||
            idx.match(/SECRET_KEY[^\n'"]*['"]([^'"]+)['"]/i) ||
            idx.match(/eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9\.[a-zA-Z0-9_\-\.]+/);
  if (m) serviceKey = m[1] || m[0];
} catch (e) {}

if (!serviceKey) {
  serviceKey = 'sb_publishable_CyhLcKzUf6AwJDGF-6tApQ_xTPFwMdL';
}

console.log('Querying Supabase at:', SUPABASE_URL);

async function run() {
  // Filter for records on 4th November, 2026
  const start = '2026-11-04T00:00:00.000Z';
  const end = '2026-11-04T23:59:59.999Z';
  
  const endpoint = `${SUPABASE_URL}/rest/v1/verification_history?service_type=ilike.*personalization*&created_at=gte.${start}&created_at=lte.${end}&order=created_at.desc`;
  console.log('Fetching:', endpoint);

  const res = await fetch(endpoint, {
    headers: {
      'apikey': serviceKey,
      'Authorization': `Bearer ${serviceKey}`,
      'Content-Type': 'application/json'
    }
  });

  const records = await res.json();
  console.log(`Found ${Array.isArray(records) ? records.length : 0} records for 4th November 2026:`);
  console.log(JSON.stringify(records, null, 2));

  // Also check without the service_type filter just in case service_type was stored differently (e.g. 'premium', 'slip', etc.)
  if (Array.isArray(records) && records.length === 0) {
    console.log('Checking all verification_history on 4th November 2026...');
    const allRes = await fetch(`${SUPABASE_URL}/rest/v1/verification_history?created_at=gte.${start}&created_at=lte.${end}&order=created_at.desc`, {
      headers: {
        'apikey': serviceKey,
        'Authorization': `Bearer ${serviceKey}`
      }
    });
    const allRecords = await allRes.json();
    console.log(`All records on 4th Nov 2026 (${Array.isArray(allRecords) ? allRecords.length : 0}):`, JSON.stringify(allRecords, null, 2));
  }
}

run().catch(console.error);

