#!/usr/bin/env node
/**
 * scripts/verify-slip-layout.js
 * Thin compatibility wrapper around verify-guardrails.js (--section personalization_slip).
 */
const { execFileSync } = require('child_process');
const path = require('path');

const extra = process.argv.slice(2);
const target = path.join(__dirname, 'verify-guardrails.js');
try {
  execFileSync(process.execPath, [target, '--section', 'personalization_slip', ...extra], { stdio: 'inherit' });
} catch (err) {
  process.exit(err.status || 1);
}
