#!/usr/bin/env node
/**
 * verify-syntax.js
 * Pre-flight verification tool for NIMC project files.
 * Verifies syntax of Cloudflare Worker index.js and TypeScript types in Next.js.
 */

const { execSync } = require('child_process');
const path = require('path');
const fs = require('fs');

const NEXT_DIR = path.resolve(__dirname, '../../../../');
const WORKER_INDEX = path.resolve(NEXT_DIR, '../nimc_project/src/index.js');

let hasErrors = false;

console.log('=== Pre-Flight Syntax & Type Verification ===\n');

// 1. Worker Syntax Check
if (fs.existsSync(WORKER_INDEX)) {
  process.stdout.write('[Check 1/3] Verifying Cloudflare Worker (src/index.js)... ');
  try {
    execSync(`node -c "${WORKER_INDEX}"`, { stdio: 'pipe' });
    console.log('PASSED (0 syntax errors)');
  } catch (err) {
    console.log('FAILED!');
    console.error(err.stderr ? err.stderr.toString() : err.message);
    hasErrors = true;
  }
} else {
  console.log('[Check 1/3] Worker file not found, skipping.');
}

// 2. TypeScript Check
process.stdout.write('[Check 2/3] Checking Next.js TypeScript definitions... ');
try {
  const tscBin = path.join(NEXT_DIR, 'node_modules/typescript/bin/tsc');
  if (fs.existsSync(tscBin)) {
    execSync(`node "${tscBin}" --noEmit`, { cwd: NEXT_DIR, stdio: 'pipe' });
    console.log('PASSED (0 type errors)');
  } else {
    console.log('SKIPPED (tsc not found in local node_modules)');
  }
} catch (err) {
  console.log('FAILED!');
  console.error(err.stdout ? err.stdout.toString() : (err.stderr ? err.stderr.toString() : err.message));
  hasErrors = true;
}

// 3. Protected Portal Guardrails Check
const guardScript = path.join(NEXT_DIR, 'scripts', 'verify-guardrails.js');
process.stdout.write('[Check 3/3] Verifying protected portal guardrails... ');
try {
  if (fs.existsSync(guardScript)) {
    const out = execSync(`node "${guardScript}"`, { cwd: NEXT_DIR, stdio: 'pipe' });
    console.log('PASSED');
    const text = out ? out.toString() : '';
    text.split(/\r?\n/).filter((l) => l.includes('[GUARDRAIL OPEN]') || l.includes('[WARN]')).forEach((l) => console.log('  ' + l.trim()));
  } else {
    console.log('FAILED! Missing scripts/verify-guardrails.js');
    hasErrors = true;
  }
} catch (err) {
  console.log('FAILED!');
  console.error(err.stdout ? err.stdout.toString() : '');
  console.error(err.stderr ? err.stderr.toString() : err.message);
  hasErrors = true;
}

console.log('\n=============================================');
if (hasErrors) {
  console.error('VERIFICATION FAILED: Resolve errors before deploying.');
  process.exit(1);
} else {
  console.log('ALL CHECKS PASSED: Ready for synchronization & deployment.');
}

