// Start the offline Paystack mock AND the Next.js dev server pointed at it.
//   npm run dev:mock
// No internet, no Paystack account needed. Good for building and rehearsing.

import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const nextBin = path.join(root, 'node_modules', 'next', 'dist', 'bin', 'next');

const env = {
  ...process.env,
  PAYSTACK_API_BASE: 'http://localhost:4010',
  PAYSTACK_SECRET_KEY: 'sk_test_offline_mock',
  APP_URL: process.env.APP_URL ?? 'http://localhost:3000',
};

const children = [
  spawn(process.execPath, [path.join(root, 'scripts', 'mock-paystack.mjs')], { env, stdio: 'inherit' }),
  spawn(process.execPath, [nextBin, 'dev', ...process.argv.slice(2)], { env, stdio: 'inherit', cwd: root }),
];

const stop = () => children.forEach((c) => c.kill());
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
children.forEach((c) => c.on('exit', stop));
