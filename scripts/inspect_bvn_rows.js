const { createClient } = require('@supabase/supabase-js');
const sb = createClient('https://ynljwateongqgbgfzpkg.supabase.co', 'process.env.SUPABASE_SERVICE_ROLE_KEY');

async function inspect() {
  const { data, error } = await sb
    .from('verification_history')
    .select('id, service_type, query_value, reference, status, reply, created_at, user_id, user_email')
    .ilike('service_type', '%bvn%')
    .order('created_at', { ascending: false })
    .limit(20);

  if (error) {
    console.error('Error:', error);
    return;
  }

  console.log(`Found ${data.length} BVN rows:`);
  for (const r of data) {
    console.log(`- ID: ${r.id} | Type: ${r.service_type} | Ref: ${r.reference} | Status: ${r.status} | User: ${r.user_email || r.user_id}`);
  }
}

inspect().catch(console.error);

