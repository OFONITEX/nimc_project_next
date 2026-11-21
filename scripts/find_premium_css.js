const fs = require('fs');
const readline = require('readline');

const rl = readline.createInterface({
  input: fs.createReadStream('C:/Users/REG/.gemini/antigravity/brain/d867fc05-5b97-4ce7-8701-bbbb2c350245/.system_generated/logs/transcript_full.jsonl'),
  crlfDelay: Infinity
});

let foundLines = [];
rl.on('line', (line) => {
  if (line.includes('<title>Premium Slip</title>')) {
    const obj = JSON.parse(line);
    const text = obj.content || JSON.stringify(obj.tool_calls);
    console.log('Found Premium Slip HTML line! Length:', text.length);
    foundLines.push(text);
  }
});

rl.on('close', () => {
  if (foundLines.length > 0) {
    fs.writeFileSync('scripts/premium_slip_clean.html', foundLines[0].replace(/data:image\/[a-zA-Z]+;base64,[^"']+/g, '[BASE64_IMAGE]'));
    console.log('Wrote scripts/premium_slip_clean.html');
  } else {
    console.log('No direct match');
  }
});

