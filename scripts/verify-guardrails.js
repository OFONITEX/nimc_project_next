#!/usr/bin/env node
/**
 * scripts/verify-guardrails.js
 * Unified, unlockable regression-protection guardrails for myninverify.com.
 *
 * Commands:
 *   node scripts/verify-guardrails.js                    Check all locked sections
 *   node scripts/verify-guardrails.js --check-dist       Also verify dist/ copies of locked public assets
 *   node scripts/verify-guardrails.js --section <id>     Check a single section
 *   node scripts/verify-guardrails.js --status           Print LOCKED / OPEN table
 *   node scripts/verify-guardrails.js --open <id>        Unlock a single section for updates
 *   node scripts/verify-guardrails.js --lock <id>        Re-seal hashes and lock a single section
 *   node scripts/verify-guardrails.js --init             (Maintenance) Capture hashes for all sections
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.resolve(__dirname, '..');
const PARENT = path.resolve(ROOT, '..');
const CURRENT_NAME = path.basename(ROOT);
const NEXT_DIR = CURRENT_NAME === 'nimc_project_next' ? ROOT : path.join(PARENT, 'nimc_project_next');
const PROJ_DIR = CURRENT_NAME === 'nimc_project' ? ROOT : path.join(PARENT, 'nimc_project');
const MANIFEST_REL = 'guardrails.manifest.json';
const MANIFEST_PATH = path.join(ROOT, MANIFEST_REL);

const args = process.argv.slice(2);
const hasFlag = (f) => args.includes(f);
const getArgValue = (f) => {
  const idx = args.indexOf(f);
  return idx >= 0 && args[idx + 1] ? args[idx + 1] : null;
};

const CHECK_DIST = hasFlag('--check-dist');
const SECTION_FILTER = getArgValue('--section');

function sha256Buffer(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function sha256TextNormalized(str) {
  return crypto.createHash('sha256').update(str.replace(/\r\n/g, '\n'), 'utf8').digest('hex');
}

function canReadSiblingFile() {
  try {
    fs.readFileSync(path.join(SIBLING_DIR, 'package.json'));
    return true;
  } catch (err) {
    return !(err && (err.code === 'EPERM' || err.code === 'EACCES'));
  }
}

const SIBLING_NAME = CURRENT_NAME === 'nimc_project_next' ? 'nimc_project' : 'nimc_project_next';
const SIBLING_DIR = CURRENT_NAME === 'nimc_project_next' ? PROJ_DIR : NEXT_DIR;
const SIBLING_ACCESSIBLE = canReadSiblingFile();

function safeReadFile(fp, isSibling) {
  if (isSibling && !SIBLING_ACCESSIBLE) {
    return { status: 'restricted', error: `${SIBLING_NAME} not readable in current shell` };
  }
  try {
    return { status: 'ok', buf: fs.readFileSync(fp) };
  } catch (err) {
    if (err && err.code === 'ENOENT') return { status: 'missing' };
    if (err && (err.code === 'EPERM' || err.code === 'EACCES')) {
      return { status: 'restricted', error: err.message };
    }
    return { status: 'error', error: err.message };
  }
}

function extractWorkerBlock(workerSrc, blockId) {
  const startRe = new RegExp(`//\\s*@guardrail-start:${blockId}(?:\\b|\\s)[^\\r\\n]*\\r?\\n`);
  const endMarker = `// @guardrail-end:${blockId}`;
  const startMatch = startRe.exec(workerSrc);
  if (!startMatch) return { status: 'missing-start' };
  const startIdx = startMatch.index + startMatch[0].length;
  const endIdx = workerSrc.indexOf(endMarker, startIdx);
  if (endIdx < 0) return { status: 'missing-end' };
  const body = workerSrc.slice(startIdx, endIdx).replace(/\r\n/g, '\n');
  return { status: 'ok', body, sha256: sha256TextNormalized(body), bytes: Buffer.byteLength(body, 'utf8') };
}

function loadManifest() {
  if (!fs.existsSync(MANIFEST_PATH)) {
    console.error(`[GUARDRAIL ERROR] Missing ${MANIFEST_REL} at ${MANIFEST_PATH}`);
    process.exit(1);
  }
  return JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
}

function saveManifest(manifest) {
  const text = JSON.stringify(manifest, null, 2) + '\n';
  fs.writeFileSync(MANIFEST_PATH, text, 'utf8');
  // Sync manifest to sibling workspace when accessible
  const siblingDir = CURRENT_NAME === 'nimc_project_next' ? PROJ_DIR : NEXT_DIR;
  try {
    if (fs.existsSync(siblingDir)) {
      fs.writeFileSync(path.join(siblingDir, MANIFEST_REL), text, 'utf8');
      console.log(`[SYNC] Updated ${MANIFEST_REL} in both nimc_project_next and nimc_project.`);
    }
  } catch (err) {
    console.warn(`[WARN] Could not sync ${MANIFEST_REL} to ${path.basename(siblingDir)}: ${err.message}`);
  }
}

function captureSectionHashes(sec) {
  // Files
  for (const entry of sec.files || []) {
    const nextRes = safeReadFile(path.join(NEXT_DIR, entry.path));
    const projRes = safeReadFile(path.join(PROJ_DIR, entry.path));

    if (nextRes.status === 'ok') {
      entry.next = { size: nextRes.buf.length, sha256: sha256Buffer(nextRes.buf) };
    } else if (nextRes.status === 'missing') {
      delete entry.next;
    } else {
      throw new Error(`Cannot read ${entry.path} in nimc_project_next: ${nextRes.error || nextRes.status}`);
    }

    if (projRes.status === 'ok') {
      entry.proj = { size: projRes.buf.length, sha256: sha256Buffer(projRes.buf) };
    } else if (projRes.status === 'missing') {
      delete entry.proj;
    } else {
      throw new Error(`Cannot read ${entry.path} in nimc_project: ${projRes.error || projRes.status}`);
    }

    if (!entry.next && !entry.proj) {
      throw new Error(`Protected file not found in either workspace: ${entry.path}`);
    }
    if (entry.requireSync && entry.next && entry.proj && entry.next.sha256 !== entry.proj.sha256) {
      throw new Error(`File requires identical sync before locking: ${entry.path} (nimc_project_next != nimc_project)`);
    }
  }

  // Worker blocks
  if ((sec.workerBlocks || []).length > 0) {
    const workerRes = safeReadFile(path.join(PROJ_DIR, 'src', 'index.js'));
    if (workerRes.status !== 'ok') {
      throw new Error(`Cannot read nimc_project/src/index.js: ${workerRes.error || workerRes.status}`);
    }
    const workerSrc = workerRes.buf.toString('utf8');
    for (const blk of sec.workerBlocks) {
      const ex = extractWorkerBlock(workerSrc, blk.id);
      if (ex.status !== 'ok') {
        throw new Error(`Worker block "${blk.id}" marker check failed (${ex.status}) in nimc_project/src/index.js`);
      }
      blk.bytes = ex.bytes;
      blk.sha256 = ex.sha256;
    }
  }
}

function printStatus(manifest) {
  console.log('=== Guardrails Status ===');
  for (const [id, sec] of Object.entries(manifest.sections)) {
    const state = sec.locked ? 'LOCKED' : `OPEN (unlocked ${sec.unlockedAt || 'manually'})`;
    const fileCount = (sec.files || []).length;
    const blockCount = (sec.workerBlocks || []).length;
    const callerCount = (sec.callerChecks || []).length;
    console.log(`  - ${id.padEnd(24)} ${state}  [files:${fileCount}, workerBlocks:${blockCount}, callers:${callerCount}]`);
  }
}

function verifySection(id, sec) {
  const failures = [];
  const warnings = [];
  const addFail = (msg) => failures.push(msg);

  // 1. Check files
  for (const entry of sec.files || []) {
    const curIsNext = CURRENT_NAME === 'nimc_project_next';
    const nextRes = safeReadFile(path.join(NEXT_DIR, entry.path), !curIsNext);
    const projRes = safeReadFile(path.join(PROJ_DIR, entry.path), curIsNext);

    const checkSide = (sideName, expected, res, isCurrent) => {
      if (!expected) return;
      if (res.status === 'restricted') {
        if (isCurrent) addFail(`Cannot read locked file ${entry.path} in ${sideName}: ${res.error}`);
        else warnings.push(`Skipped cross-workspace check for ${entry.path} in ${sideName} (permission restricted).`);
        return;
      }
      if (res.status !== 'ok') {
        addFail(`Missing locked file in ${sideName}: ${entry.path}`);
        return;
      }
      const actualHash = sha256Buffer(res.buf);
      if (res.buf.length !== expected.size || actualHash !== expected.sha256) {
        addFail(
          `Locked file modified in ${sideName}: ${entry.path} (size=${res.buf.length}/${expected.size}, sha256=${actualHash.slice(0, 12)}... != ${expected.sha256.slice(0, 12)}...)`
        );
      }
    };

    checkSide('nimc_project_next', entry.next, nextRes, curIsNext);
    checkSide('nimc_project', entry.proj, projRes, !curIsNext);

    if (entry.requireSync && nextRes.status === 'ok' && projRes.status === 'ok') {
      if (!nextRes.buf.equals(projRes.buf)) {
        addFail(`Workspace drift detected: ${entry.path} differs between nimc_project_next and nimc_project`);
      }
    }

    // Optional dist/ verification for public/ assets
    if (CHECK_DIST && entry.checkDist && entry.path.startsWith('public/')) {
      const distRel = 'dist/' + entry.path.slice('public/'.length);
      const distRes = safeReadFile(path.join(PROJ_DIR, distRel), curIsNext);
      const expected = entry.proj || entry.next;
      if (distRes.status === 'restricted') {
        warnings.push(`Skipped dist check for ${distRel} (permission restricted).`);
      } else if (distRes.status !== 'ok') {
        addFail(`Missing built asset: ${distRel}`);
      } else if (expected) {
        const distHash = sha256Buffer(distRes.buf);
        if (distRes.buf.length !== expected.size || distHash !== expected.sha256) {
          addFail(`Built asset hash mismatch: ${distRel} (${distHash.slice(0, 12)}... != ${expected.sha256.slice(0, 12)}...)`);
        }
      }
    }
  }

  // 2. Check anchored Worker route blocks
  if ((sec.workerBlocks || []).length > 0) {
    const workerRes = safeReadFile(path.join(PROJ_DIR, 'src', 'index.js'), CURRENT_NAME === 'nimc_project_next');
    if (workerRes.status === 'restricted') {
      warnings.push(`Skipped Worker block checks for section "${id}" (permission restricted in current shell).`);
    } else if (workerRes.status !== 'ok') {
      addFail(`Cannot read nimc_project/src/index.js for Worker block checks (${workerRes.status})`);
    } else {
      const workerSrc = workerRes.buf.toString('utf8');
      for (const blk of sec.workerBlocks) {
        const ex = extractWorkerBlock(workerSrc, blk.id);
        if (ex.status !== 'ok') {
          addFail(`Worker guardrail marker missing or broken: @guardrail:${blk.id} (${ex.status}) in src/index.js`);
        } else if (ex.sha256 !== blk.sha256) {
          addFail(
            `Locked Worker block modified: "${blk.id}" in nimc_project/src/index.js (bytes=${ex.bytes}/${blk.bytes}, sha256=${ex.sha256.slice(0, 12)}... != ${blk.sha256.slice(0, 12)}...)`
          );
        }
      }
    }
  }

  // 3. Check caller checks (enforce routing rules without blocking UI text updates)
  for (const cc of sec.callerChecks || []) {
    const fp = path.join(ROOT, cc.path);
    const res = safeReadFile(fp);
    if (res.status !== 'ok') {
      addFail(`Missing caller file: ${cc.path}`);
      continue;
    }
    const text = res.buf.toString('utf8');
    for (const token of cc.mustInclude || []) {
      if (!text.includes(token)) {
        addFail(`${cc.path} missing required call/token "${token}" (${cc.reason || 'caller contract'})`);
      }
    }
    for (const pat of cc.mustNotMatchRegex || []) {
      if (new RegExp(pat).test(text)) {
        addFail(`${cc.path} violated forbidden pattern /${pat}/ (${cc.reason || 'caller contract'})`);
      }
    }
  }

  // 4. Check text invariants on source files
  for (const inv of sec.invariants || []) {
    const baseDir = inv.workspace === 'proj' ? PROJ_DIR : inv.workspace === 'next' ? NEXT_DIR : ROOT;
    const isSibling = baseDir !== ROOT;
    const fp = path.join(baseDir, inv.path);
    const res = safeReadFile(fp, isSibling);
    if (res.status === 'restricted') {
      warnings.push(`Skipped invariant check on ${inv.path} (permission restricted).`);
      continue;
    }
    if (res.status !== 'ok') {
      addFail(`Missing file for invariant check: ${inv.path}`);
      continue;
    }
    const text = res.buf.toString('utf8');
    for (const token of inv.mustInclude || []) {
      if (!text.includes(token)) {
        addFail(`${inv.path} missing required invariant "${token}"`);
      }
    }
    if (inv.regexCount) {
      const count = (text.match(new RegExp(inv.regexCount.pattern, 'g')) || []).length;
      if (count < inv.regexCount.min) {
        addFail(`${inv.path} expected >= ${inv.regexCount.min} matches for /${inv.regexCount.pattern}/ (found ${count})`);
      }
    }
  }

  return { failures, warnings };
}

// ── CLI Dispatch ─────────────────────────────────────────────────────────────
const manifest = loadManifest();

if (hasFlag('--status')) {
  printStatus(manifest);
  process.exit(0);
}

if (hasFlag('--init')) {
  for (const [id, sec] of Object.entries(manifest.sections)) {
    captureSectionHashes(sec);
    console.log(`[INIT] Captured hashes for "${id}"`);
  }
  saveManifest(manifest);
  process.exit(0);
}

const openId = getArgValue('--open');
if (openId) {
  const sec = manifest.sections[openId];
  if (!sec) {
    console.error(`[GUARDRAIL ERROR] Unknown section "${openId}". Valid sections: ${Object.keys(manifest.sections).join(', ')}`);
    process.exit(1);
  }
  sec.locked = false;
  sec.unlockedAt = new Date().toISOString();
  const reason = getArgValue('--reason');
  if (reason) sec.unlockedReason = reason;
  saveManifest(manifest);
  console.log(`\n================================================================`);
  console.log(`[GUARDRAIL OPENED] Section "${openId}" is now OPEN for updates.`);
  console.log(`When finished testing, re-seal it with:`);
  console.log(`  npm run guardrails:lock -- ${openId}`);
  console.log(`================================================================\n`);
  process.exit(0);
}

const lockId = getArgValue('--lock');
if (lockId) {
  const sec = manifest.sections[lockId];
  if (!sec) {
    console.error(`[GUARDRAIL ERROR] Unknown section "${lockId}". Valid sections: ${Object.keys(manifest.sections).join(', ')}`);
    process.exit(1);
  }
  captureSectionHashes(sec);
  sec.locked = true;
  delete sec.unlockedAt;
  delete sec.unlockedReason;
  saveManifest(manifest);
  const { failures, warnings } = verifySection(lockId, sec);
  for (const w of warnings) console.warn(`  [WARN] ${w}`);
  if (failures.length > 0) {
    console.error(`\n[GUARDRAIL LOCK FAILED] Section "${lockId}" still has invariant errors:`);
    for (const f of failures) console.error(`  - ${f}`);
    process.exit(1);
  }
  console.log(`[GUARDRAIL LOCKED] Section "${lockId}" re-hashed, locked, and verified.`);
  process.exit(0);
}

// Default: Verify locked sections
console.log('=== Portal Guardrails Verification ===');
const targets = SECTION_FILTER
  ? [[SECTION_FILTER, manifest.sections[SECTION_FILTER]]]
  : Object.entries(manifest.sections);

if (SECTION_FILTER && !manifest.sections[SECTION_FILTER]) {
  console.error(`[GUARDRAIL ERROR] Unknown section "${SECTION_FILTER}". Valid sections: ${Object.keys(manifest.sections).join(', ')}`);
  process.exit(1);
}

let anyFailed = false;
const uniqueWarnings = new Set();

for (const [id, sec] of targets) {
  if (!sec.locked) {
    console.log(`  [GUARDRAIL OPEN] "${id}" is currently UNLOCKED (opened ${sec.unlockedAt || 'manually'}).`);
    console.log(`                   Remember to re-lock when done: npm run guardrails:lock -- ${id}`);
    continue;
  }
  const { failures, warnings } = verifySection(id, sec);
  for (const w of warnings) uniqueWarnings.add(w);
  if (failures.length > 0) {
    anyFailed = true;
    console.error(`\n----------------------------------------------------------------`);
    console.error(`[LOCKED SECTION CHANGED] Guardrail: "${id}" (${sec.label || id})`);
    for (const f of failures) {
      console.error(`  - ${f}`);
    }
    console.error(`\nThis section is PROTECTED. To make intentional updates:`);
    console.error(`  1. Open it:   npm run guardrails:open -- ${id}`);
    console.error(`  2. Make & verify your changes`);
    console.error(`  3. Re-lock:   npm run guardrails:lock -- ${id}`);
    console.error(`----------------------------------------------------------------`);
  } else {
    console.log(`  [PASSED] ${id}`);
  }
}

for (const w of uniqueWarnings) {
  console.warn(`  [WARN] ${w}`);
}

if (anyFailed) {
  process.exit(1);
}
console.log(`[PASSED] Guardrails check completed${CHECK_DIST ? ' (including dist/ assets)' : ''}.`);
