async function checkLiveWorker() {
  const resp = await fetch('https://myninverify.com/api/personalization-status', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      tracking_id: 'BTVX179423598DO'
    })
  });

  const json = await resp.json();
  console.log('Worker response:', JSON.stringify(json, null, 2));
}

checkLiveWorker().catch(console.error);
