const fs = require('fs');
const path = require('path');

const srcRoot = 'C:/Users/REG/Downloads/nimc_project (2)/nimc_project_next';
const destRoot = 'C:/Users/REG/Downloads/nimc_project (2)/nimc_project';

const filesToSync = [
  'app/providers.tsx',
  'components/modules/ipe/IpeClearancePage.tsx',
  'components/modules/validation/ValidationPage.tsx',
  'components/modules/personalization/PersonalizationPage.tsx',
  'components/modules/personalization/PersonalizationSlipCards.tsx',
  'components/layout/Sidebar.tsx',
  'components/layout/Topbar.tsx'
];

for (const f of filesToSync) {
  const src = path.join(srcRoot, f);
  const dest = path.join(destRoot, f);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(src, dest);
  console.log(`Synced ${f} -> nimc_project`);
}

console.log('All files synced to nimc_project successfully!');

