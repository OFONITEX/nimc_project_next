const { spawn } = require('child_process');
const path = require('path');

const nextBin = require.resolve('next/dist/bin/next');
const existingOpts = process.env.NODE_OPTIONS || '';
const extraOpts = '--max-http-header-size=131072 --dns-result-order=ipv4first';
const mergedOpts = `${existingOpts} ${extraOpts}`.trim();

const child = spawn(process.execPath, [nextBin, 'dev', ...process.argv.slice(2)], {
  stdio: 'inherit',
  cwd: path.resolve(__dirname, '..'),
  env: {
    ...process.env,
    NODE_OPTIONS: mergedOpts,
  },
});

child.on('exit', (code) => {
  process.exit(code ?? 0);
});
