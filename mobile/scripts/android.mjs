#!/usr/bin/env node
// `npm run android [-- --worker <host>]`: dev-client build + install, optionally pointed at another worker.
//   npm run android                                  → EXPO_PUBLIC_API_URL from .env.local, else the emulator default
//   npm run android -- --worker hangmanonline.in     → https://hangmanonline.in/api/
//   npm run android -- --worker 192.168.1.2:8787     → http://192.168.1.2:8787/api/  (local worker, physical device)
// A real env var beats .env.local, so --worker wins. Any other args are passed through to `expo run:android`.
import { spawn } from 'node:child_process';

const args = process.argv.slice(2);
const env = { ...process.env };

const i = args.findIndex((a) => a === '--worker' || a.startsWith('--worker='));
if (i !== -1) {
  const value = args[i].includes('=') ? args[i].split('=')[1] : args[i + 1];
  args.splice(i, args[i].includes('=') ? 1 : 2);
  if (!value) {
    console.error('--worker needs a value, e.g. --worker hangmanonline.in');
    process.exit(1);
  }
  let url = value;
  if (!/^https?:\/\//.test(url)) {
    const isLocal = /^(localhost|\d{1,3}(\.\d{1,3}){3})(:\d+)?(\/|$)/.test(url);
    url = `${isLocal ? 'http' : 'https'}://${url}`;
  }
  url = url.replace(/\/+$/, '');
  if (!url.endsWith('/api')) url += '/api';
  env.EXPO_PUBLIC_API_URL = `${url}/`;
  console.log(`[android] worker → ${env.EXPO_PUBLIC_API_URL}`);
}

const child = spawn('npx', ['expo', 'run:android', ...args], { stdio: 'inherit', env });
child.on('exit', (code) => process.exit(code ?? 1));
