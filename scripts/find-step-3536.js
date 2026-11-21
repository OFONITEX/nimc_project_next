const fs = require('fs');
const readline = require('readline');

async function dumpTemplate() {
  const fileStream = fs.createReadStream('C:/Users/REG/.gemini/antigravity/brain/d867fc05-5b97-4ce7-8701-bbbb2c350245/.system_generated/logs/transcript_full.jsonl');
  const rl = readline.createInterface({ input: fileStream, crlfDelay: Infinity });

  for await (const line of rl) {
    if (line.includes('"step_index":3536')) {
      const data = JSON.parse(line);
      console.log('Found step 3536! Content length:', data.content?.length);
      fs.writeFileSync('C:/Users/REG/Downloads/nimc_project (2)/nimc_project_next/scripts/step_3536_exact.html', data.content || '');
      break;
    }
  }
}
dumpTemplate().catch(console.error);

