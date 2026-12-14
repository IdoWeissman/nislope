// Decides whether a merge to main publishes an over-the-air update of the phone app
// (.github/workflows/mobile-update.yml, apps/mobile/README.md → "Updates"). Pure functions: the
// runner (mobile-update-gate.mjs) gathers the facts from git, GitHub and EAS.

/** The checks that must pass on the merge commit: workflow name → job name. */
export const REQUIRED_CHECKS = { CI: 'check', 'Mobile smoke test': 'Mobile smoke test' };

/** Files under apps/mobile that don't change what runs on phones. */
const NOT_APP_CODE = [
  /^apps\/mobile\/\.maestro\//,
  /^apps\/mobile\/store\//,
  /^apps\/mobile\/src\/__tests__\//,
  /\.test\.tsx?$/,
  /(^|\/)README\.md$/,
];

/** Whether a changed file is code or config that reaches phones in an update. */
export function isAppCode(path) {
  return path.startsWith('apps/mobile/') && !NOT_APP_CODE.some((re) => re.test(path));
}

/** Whether the API changed too, so the update waits until that API is live. */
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
 *   changedFiles: string[],     // since the last published update (or the merge's parent)
 *   newerFiles: string[],       // changed on main after this commit
 *   checks: Record<string, CheckState>,
 * }} facts
 * @returns {Gate}
 */
export function gate({ hasToken, changedFiles, newerFiles, checks }) {
  if (!hasToken)
    return {
      kind: 'skip',
      reason: 'no-token',
      detail: 'No EXPO_TOKEN secret: add one (expo.dev → Access tokens) to publish updates.',
    };
  if (!changedFiles.some(isAppCode))
    return {
      kind: 'skip',
      reason: 'no-app-change',
      detail: 'No app code changed since the last update.',
    };
  if (newerFiles.some(isAppCode))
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
  return { kind: 'publish', waitForApi: touchesApi(changedFiles) };
}

/**
 * The state of one required check from the commit's workflow runs and their jobs.
 * @param {{ status: string, conclusion: string | null } | undefined} job
 * @returns {CheckState}
 */
export function checkState(job) {
  if (!job) return 'missing';
  if (job.status !== 'completed') return 'pending';
  return job.conclusion === 'success' ? 'success' : 'failure';
}
