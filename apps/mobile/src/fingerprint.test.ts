import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

const fingerprint = (env: Record<string, string>) =>
  execFileSync('node', ['scripts/fingerprint.mjs'], {
    cwd: `${__dirname}/..`,
    encoding: 'utf8',
    env: { ...process.env, GOOGLE_MAPS_ANDROID_API_KEY: '', ...env },
  }).trim();

describe('fingerprint', () => {
  it('is the same with and without the Google Maps key', () => {
    const without = fingerprint({});
    expect(without).toMatch(/^[0-9a-f]{40}$/);
    expect(fingerprint({ GOOGLE_MAPS_ANDROID_API_KEY: 'AIza-example-key' })).toBe(without);
  }, 60_000);
});
