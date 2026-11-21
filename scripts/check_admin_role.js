const dns = require('dns');
dns.setServers(['8.8.8.8', '1.1.1.1']);

const SUPABASE_URL = 'https://ynljwateongqgbgfzpkg.supabase.co';
const serviceKey = 'process.env.SUPABASE_SERVICE_ROLE_KEY';

async function checkUserRole() {
  const email = 'brinoekanem@gmail.com';
  const url = `${SUPABASE_URL}/rest/v1/users?email=ilike.${encodeURIComponent(email)}`;
  const resp = await fetch(url, {
    headers: {
      'apikey': serviceKey,
      'Authorization': `Bearer ${serviceKey}`
    }
  });
  const data = await resp.json();
  console.log('User record in Supabase:', JSON.stringify(data, null, 2));
}

checkUserRole().catch(console.error);
