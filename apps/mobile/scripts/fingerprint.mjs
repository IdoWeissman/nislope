// Prints the app's Android fingerprint: the runtime version an over-the-air update is published
// for, and the one a store build gets (runtimeVersion policy "fingerprint", fingerprint.config.js).
import { execFileSync } from 'node:child_process';

const out = execFileSync('npx', ['expo-updates', 'fingerprint:generate', '--platform', 'android'], {
  encoding: 'utf8',
  stdio: ['ignore', 'pipe', 'inherit'],
});
console.log(JSON.parse(out).hash);
