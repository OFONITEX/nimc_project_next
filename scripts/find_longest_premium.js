const fs = require('fs');
const readline = require('readline');

const rl = readline.createInterface({
  input: fs.createReadStream('C:/Users/REG/.gemini/antigravity/brain/d867fc05-5b97-4ce7-8701-bbbb2c350245/.system_generated/logs/transcript_full.jsonl'),
  crlfDelay: Infinity
});

let longest = '';
rl.on('line', (line) => {
  if (line.includes('<title>Premium Slip</title>') && line.length > longest.length) {
    longest = line;
  }
});

rl.on('close', () => {
  console.log('Longest length:', longest.length);
  const obj = JSON.parse(longest);
  const text = obj.content || JSON.stringify(obj.tool_calls);
  fs.writeFileSync('scripts/longest_premium.html', text.replace(/data:image\/[a-zA-Z]+;base64,[^"']+/g, '[BASE64_IMAGE]'));
  console.log('Saved scripts/longest_premium.html');
});

