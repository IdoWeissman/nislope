export const REQUIRED_CHECKS = { CI: 'check', 'Mobile smoke test': 'Mobile smoke test' };

const NOT_APP_CODE = [
  /^apps\/mobile\/\.maestro\//,
  /^apps\/mobile\/store\//,
  /^apps\/mobile\/src\/__tests__\//,
  /\.test\.tsx?$/,
  /(^|\/)README\.md$/,
];

export function isAppCode(path) {
  return path.startsWith('apps/mobile/') && !NOT_APP_CODE.some((re) => re.test(path));
}

export function touchesApi(paths) {
  return paths.some((p) => p.startsWith('apps/api/'));
}

/**
 * @typedef {'success' | 'pending' | 'failure' | 'missing'} CheckState
 * @typedef {{ kind: 'publish', waitForApi: boolean }
 *   | { kind: 'skip', reason: 'no-token' | 'no-app-change' | 'superseded' | 'checks-pending' | 'checks-failed', detail: string }} Gate
 */

/**
 * @param {{
 *   hasToken: boolean,
 *   filesSinceLastUpdate: string[],
 *   filesOnMainAfter: string[],
 *   checks: Record<string, CheckState>,
 * }} facts
 * @returns {Gate}
 */
export function gate({ hasToken, filesSinceLastUpdate, filesOnMainAfter, checks }) {
  if (!hasToken)
    return {
      kind: 'skip',
      reason: 'no-token',
      detail: 'No EXPO_TOKEN secret: add one (expo.dev → Access tokens) to publish updates.',
    };
  if (!filesSinceLastUpdate.some(isAppCode))
    return {
      kind: 'skip',
      reason: 'no-app-change',
      detail: 'No app code changed since the last update.',
    };
  if (filesOnMainAfter.some(isAppCode))
    return {
      kind: 'skip',
      reason: 'superseded',
      detail: 'A newer merge changed the app; its run publishes this change too.',
    };
  const states = Object.keys(REQUIRED_CHECKS).map((name) => [name, checks[name] ?? 'missing']);
  const failed = states.filter(([, s]) => s === 'failure');
  if (failed.length)
    return {
      kind: 'skip',
      reason: 'checks-failed',
      detail: `Didn't pass on this commit: ${failed.map(([n]) => n).join(', ')}.`,
    };
  const waiting = states.filter(([, s]) => s !== 'success');
  if (waiting.length)
    return {
      kind: 'skip',
      reason: 'checks-pending',
      detail: `Waiting for ${waiting.map(([n]) => n).join(', ')}; the run after it finishes publishes.`,
    };
  return { kind: 'publish', waitForApi: touchesApi(filesSinceLastUpdate) };
}

/**
 * @param {{ status: string, conclusion: string | null } | undefined} job
 * @returns {CheckState}
 */
export function checkState(job) {
  if (!job) return 'missing';
  if (job.status !== 'completed') return 'pending';
  return job.conclusion === 'success' ? 'success' : 'failure';
}
