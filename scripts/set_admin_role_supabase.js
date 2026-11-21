const dns = require('dns');
dns.setServers(['8.8.8.8', '1.1.1.1']);

const SUPABASE_URL = 'https://ynljwateongqgbgfzpkg.supabase.co';
const serviceKey = 'process.env.SUPABASE_SERVICE_ROLE_KEY';

async function setAdminRole() {
  const email = 'brinoekanem@gmail.com';
  console.log(`Setting role = 'admin' for ${email} in Supabase...`);

  const url = `${SUPABASE_URL}/rest/v1/users?email=ilike.${encodeURIComponent(email)}`;
  const resp = await fetch(url, {
    method: 'PATCH',
    headers: {
      'apikey': serviceKey,
      'Authorization': `Bearer ${serviceKey}`,
      'Content-Type': 'application/json',
      'Prefer': 'return=representation'
    },
    body: JSON.stringify({
      role: 'admin'
    })
  });

  console.log('Update status:', resp.status);
  const data = await resp.json();
  console.log('Updated user record:', JSON.stringify(data, null, 2));
}

setAdminRole().catch(console.error);

