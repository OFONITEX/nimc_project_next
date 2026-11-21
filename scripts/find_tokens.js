const fs = require('fs');
const readline = require('readline');

const rl = readline.createInterface({
  input: fs.createReadStream('C:/Users/REG/.gemini/antigravity/brain/d867fc05-5b97-4ce7-8701-bbbb2c350245/.system_generated/logs/transcript_full.jsonl'),
  crlfDelay: Infinity
});

const found = new Set();
rl.on('line', (line) => {
  if (line.includes('download_personalization_slip.php?token=')) {
    const regex = /https?:\/\/[^\s"'\\`]+download_personalization_slip\.php\?token=[a-zA-Z0-9]+/g;
    let match;
    while ((match = regex.exec(line)) !== null) {
      if (!found.has(match[0])) {
        found.add(match[0]);
        console.log(match[0]);
      }
    }
  }
});

