const fs = require('fs');
const { execSync } = require('child_process');

function prepareAndRender() {
  const photoB64 = 'data:image/jpeg;base64,' + fs.readFileSync('C:\\Users\\REG\\.gemini\\antigravity\\brain\\d867fc05-5b97-4ce7-8701-bbbb2c350245\\cropped_sam_photo.jpg').toString('base64');
  const qrB64 = 'data:image/jpeg;base64,' + fs.readFileSync('C:\\Users\\REG\\.gemini\\antigravity\\brain\\d867fc05-5b97-4ce7-8701-bbbb2c350245\\cropped_sam_qr.jpg').toString('base64');

  let html = fs.readFileSync('scripts/test_p111_render.html', 'utf8');
  html = html.replace('id="citizen-photo" src=""', `id="citizen-photo" src="${photoB64}"`);
  html = html.replace('id="qr-code" src=""', `id="qr-code" src="${qrB64}"`);
  fs.writeFileSync('scripts/test_p111_render_populated.html', html);

  const chrome = '"C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe"';
  const htmlPath = 'C:/Users/REG/Downloads/nimc_project (2)/nimc_project_next/scripts/test_p111_render_populated.html';
  const outPng = 'C:/Users/REG/.gemini/antigravity/brain/d867fc05-5b97-4ce7-8701-bbbb2c350245/test_p111_render_calibrated.png';
  const cmd = `${chrome} --headless --disable-gpu --screenshot="${outPng}" --window-size=1000,1400 "file:///${htmlPath}"`;
  execSync(cmd);
  console.log('Rendered screenshot saved to:', outPng, 'size:', fs.statSync(outPng).size);
}

prepareAndRender();

