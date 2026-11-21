const fs = require('fs');
const readline = require('readline');

async function searchTranscript() {
  const fileStream = fs.createReadStream('C:/Users/REG/.gemini/antigravity/brain/d867fc05-5b97-4ce7-8701-bbbb2c350245/.system_generated/logs/transcript_full.jsonl');
  const rl = readline.createInterface({ input: fileStream, crlfDelay: Infinity });

  for await (const line of rl) {
    if (line.includes('download_personalization_slip.php') && line.includes('<!DOCTYPE html>')) {
      const data = JSON.parse(line);
      console.log('Found full HTML in step:', data.step_index);
      const content = data.content || data.tool_calls?.[0]?.args?.CommandLine || '';
      fs.writeFileSync('C:/Users/REG/Downloads/nimc_project (2)/nimc_project_next/scripts/found_ageverify_slip.html', content);
      break;
    }
  }
}
searchTranscript().catch(console.error);

