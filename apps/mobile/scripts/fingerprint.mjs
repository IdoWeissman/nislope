import { execFileSync } from 'node:child_process';

// On Windows npx is npx.cmd, which Node only runs through a shell.
const out = execFileSync('npx', ['expo-updates', 'fingerprint:generate', '--platform', 'android'], {
  encoding: 'utf8',
  stdio: ['ignore', 'pipe', 'inherit'],
  shell: process.platform === 'win32',
});
console.log(JSON.parse(out).hash);
