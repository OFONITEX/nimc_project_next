const fs = require('fs');
const readline = require('readline');

const rl = readline.createInterface({
  input: fs.createReadStream('C:/Users/REG/.gemini/antigravity/brain/d867fc05-5b97-4ce7-8701-bbbb2c350245/.system_generated/logs/transcript_full.jsonl'),
  crlfDelay: Infinity
});

let idx = 0;
rl.on('line', (line) => {
  idx++;
  if (idx >= 3520 && idx <= 3540) {
    const obj = JSON.parse(line);
    console.log(`[Line ${idx}] step_index: ${obj.step_index}, type: ${obj.type}`);
    if (obj.tool_calls) console.log('  tool_calls:', JSON.stringify(obj.tool_calls).slice(0, 150));
    if (obj.content) console.log('  content:', String(obj.content).slice(0, 150));
  }
});

