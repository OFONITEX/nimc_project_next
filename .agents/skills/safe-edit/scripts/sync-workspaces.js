#!/usr/bin/env node
/**
 * sync-workspaces.js
 * Safely synchronizes frontend components, pages, public assets, and schemas
 * between `nimc_project_next` (active dev workspace) and `nimc_project` (Cloudflare deployment root).
 */

const fs = require('fs');
const path = require('path');

const NEXT_DIR = path.resolve(__dirname, '../../../../'); // nimc_project_next
const PROJ_DIR = path.resolve(NEXT_DIR, '../nimc_project');

console.log('--- NIMC Workspace Synchronizer ---');
console.log(`Source (Next.js):     ${NEXT_DIR}`);
console.log(`Target (Deployment):  ${PROJ_DIR}`);

if (!fs.existsSync(PROJ_DIR)) {
  console.error(`[Error] Target deployment directory not found: ${PROJ_DIR}`);
  process.exit(1);
}

// Folders and files to sync
const SYNC_PATHS = [
  'components',
  'app',
  'public',
  'schemas',
  'models',
  'redux',
  'lib',
  'helpers'
];

function copyRecursive(src, dest) {
  if (!fs.existsSync(src)) return 0;
  const stat = fs.statSync(src);
  let count = 0;

  if (stat.isDirectory()) {
    if (!fs.existsSync(dest)) fs.mkdirSync(dest, { recursive: true });
    const entries = fs.readdirSync(src);
    for (const entry of entries) {
      if (entry === 'node_modules' || entry === '.next' || entry === '.git') continue;
      count += copyRecursive(path.join(src, entry), path.join(dest, entry));
    }
  } else {
    // Only copy if modified or non-existent
    let shouldCopy = true;
    if (fs.existsSync(dest)) {
      const srcBuf = fs.readFileSync(src);
      const destBuf = fs.readFileSync(dest);
      if (srcBuf.equals(destBuf)) {
        shouldCopy = false;
      }
    }
    if (shouldCopy) {
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.copyFileSync(src, dest);
      count++;
    }
  }
  return count;
}

let totalSynced = 0;
for (const rel of SYNC_PATHS) {
  const src = path.join(NEXT_DIR, rel);
  const dest = path.join(PROJ_DIR, rel);
  const copied = copyRecursive(src, dest);
  if (copied > 0) {
    console.log(`  [Synced] ${rel}: ${copied} file(s) updated`);
    totalSynced += copied;
  }
}

console.log(`\nSync complete. Total updated files: ${totalSynced}`);
if (totalSynced > 0) {
  console.log('[Note] Remember to rebuild static assets in nimc_project before deploying:');
  console.log('       npm run build && wrangler deploy');
}

