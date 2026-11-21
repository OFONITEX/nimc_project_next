const fs = require('fs');
const readline = require('readline');

const rl = readline.createInterface({
  input: fs.createReadStream('C:/Users/REG/.gemini/antigravity/brain/d867fc05-5b97-4ce7-8701-bbbb2c350245/.system_generated/logs/transcript_full.jsonl'),
  crlfDelay: Infinity
});

let found = false;
rl.on('line', (line) => {
  if (line.includes('27bc1e9ea7efd7b21a8401ef7c4f19f1b2f627e1d517c132') && line.includes('<!DOCTYPE html>')) {
    const obj = JSON.parse(line);
    const content = obj.content || '';
    console.log('Found full HTML! Length:', content.length);
    fs.writeFileSync('scripts/ageverify_live_template.html', content);
    found = true;
  }
});

rl.on('close', () => {
  if (!found) console.log('Not found by exact match, checking other lines...');
});

