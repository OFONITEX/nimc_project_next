const fs = require('fs');
const readline = require('readline');

async function search() {
  const fileStream = fs.createReadStream('C:/Users/REG/.gemini/antigravity/brain/d867fc05-5b97-4ce7-8701-bbbb2c350245/.system_generated/logs/transcript_full.jsonl');
  const rl = readline.createInterface({ input: fileStream, crlfDelay: Infinity });

  for await (const line of rl) {
    if (line.includes('text.substring') || line.includes('text.slice')) {
      const data = JSON.parse(line);
      console.log('step:', data.step_index, data.tool_calls?.[0]?.args?.CommandLine || data.tool_calls?.[0]?.args?.Content || '');
    }
  }
}

search().catch(console.error);
