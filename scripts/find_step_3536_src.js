const fs = require('fs');
const readline = require('readline');

const rl = readline.createInterface({
  input: fs.createReadStream('C:/Users/REG/.gemini/antigravity/brain/d867fc05-5b97-4ce7-8701-bbbb2c350245/.system_generated/logs/transcript_full.jsonl'),
  crlfDelay: Infinity
});

rl.on('line', (line) => {
  if (line.includes('step_3536_slip_html') && line.includes('write_file')) {
    const obj = JSON.parse(line);
    console.log(JSON.stringify(obj.tool_calls).slice(0, 500));
  }
});

