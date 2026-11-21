const apiKey = 'av_live_68735df178f2441999252efebf0fdfcf';
const trackingId = '0TH2X4CSW5LC7AD';

async function test() {
  console.log('Testing personalization status...');
  const stResp = await fetch('https://ageverify.com.ng/api/v1/personalization_status.php', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'Authorization': `Bearer ${apiKey}`
    },
    body: JSON.stringify({
      api_key: apiKey,
      tracking_id: trackingId
    })
  });
  console.log('Status HTTP:', stResp.status);
  const stText = await stResp.text();
  console.log('Status response:', stText);

  console.log('\nTesting personalization submission...');
  const subResp = await fetch('https://ageverify.com.ng/api/v1/personalization.php', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'Authorization': `Bearer ${apiKey}`
    },
    body: JSON.stringify({
      api_key: apiKey,
      tracking_id: trackingId,
      slip_type: 'premium'
    })
  });
  console.log('Sub HTTP:', subResp.status);
  const subText = await subResp.text();
  console.log('Sub response:', subText);
}

test().catch(console.error);

