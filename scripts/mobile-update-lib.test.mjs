import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { REQUIRED_CHECKS, checkState, gate, isAppCode, touchesApi } from './mobile-update-lib.mjs';

const green = { CI: 'success', 'Mobile smoke test': 'success' };
const facts = (over = {}) => ({
  hasToken: true,
  filesSinceLastUpdate: ['apps/mobile/src/screens/Trips.tsx'],
  filesOnMainAfter: [],
  checks: green,
  ...over,
});

test('app code is what reaches phones', () => {
  assert.equal(isAppCode('apps/mobile/app/(app)/index.tsx'), true);
  assert.equal(isAppCode('apps/mobile/package.json'), true);
  assert.equal(isAppCode('apps/mobile/src/lib/versions.test.ts'), false);
  assert.equal(isAppCode('apps/mobile/src/__tests__/render.tsx'), false);
  assert.equal(isAppCode('apps/mobile/.maestro/smoke.yaml'), false);
  assert.equal(isAppCode('apps/mobile/store/release-notes/0.5.0.txt'), false);
  assert.equal(isAppCode('apps/mobile/README.md'), false);
  assert.equal(isAppCode('apps/web/src/main.tsx'), false);
});

test('publishes app changes once both checks pass', () => {
  assert.deepEqual(gate(facts()), { kind: 'publish', waitForApi: false });
});

test('waits for the API when it changed too', () => {
  const changed = ['apps/mobile/src/a.ts', 'apps/api/schema.graphql'];
  assert.deepEqual(gate(facts({ filesSinceLastUpdate: changed })), {
    kind: 'publish',
    waitForApi: true,
  });
  assert.equal(touchesApi(['apps/web/x.ts']), false);
});

test('skips without a token, before anything else', () => {
  assert.equal(gate(facts({ hasToken: false, checks: {} })).reason, 'no-token');
});

test('skips merges that change no app code', () => {
  const g = gate(
    facts({ filesSinceLastUpdate: ['apps/mobile/.maestro/smoke.yaml', 'apps/api/a.ts'] }),
  );
  assert.equal(g.reason, 'no-app-change');
});

test('leaves it to a newer merge that changed the app', () => {
  assert.equal(gate(facts({ filesOnMainAfter: ['apps/mobile/app/x.tsx'] })).reason, 'superseded');
  assert.equal(gate(facts({ filesOnMainAfter: ['apps/web/x.tsx'] })).kind, 'publish');
});

test('never publishes past a failed or unfinished check', () => {
  const failed = gate(facts({ checks: { ...green, CI: 'failure' } }));
  assert.equal(failed.reason, 'checks-failed');
  assert.match(failed.detail, /CI/);
  assert.equal(gate(facts({ checks: { CI: 'success' } })).reason, 'checks-pending');
  assert.equal(
    gate(facts({ checks: { ...green, 'Mobile smoke test': 'pending' } })).reason,
    'checks-pending',
  );
});

test('reads a job into a check state', () => {
  assert.equal(checkState(undefined), 'missing');
  assert.equal(checkState({ status: 'in_progress', conclusion: null }), 'pending');
  assert.equal(checkState({ status: 'completed', conclusion: 'success' }), 'success');
  assert.equal(checkState({ status: 'completed', conclusion: 'cancelled' }), 'failure');
});

test('the required checks name real workflows and jobs', () => {
  const files = { CI: 'ci.yml', 'Mobile smoke test': 'mobile-e2e.yml' };
  for (const [workflow, job] of Object.entries(REQUIRED_CHECKS)) {
    const yaml = readFileSync(
      new URL(`../.github/workflows/${files[workflow]}`, import.meta.url),
      'utf8',
    );
    assert.match(yaml, new RegExp(`^name: ${workflow}$`, 'm'));
    assert.match(yaml, new RegExp(`^  ${job}:$|^    name: ${job}$`, 'm'));
  }
});
