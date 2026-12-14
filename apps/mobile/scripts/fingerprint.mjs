import { execFileSync } from 'node:child_process';

const out = execFileSync('npx', ['expo-updates', 'fingerprint:generate', '--platform', 'android'], {
  encoding: 'utf8',
  stdio: ['ignore', 'pipe', 'inherit'],
});
console.log(JSON.parse(out).hash);
