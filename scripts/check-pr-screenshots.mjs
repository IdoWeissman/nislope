#!/usr/bin/env node
/**
 * Fails when a pull request changes UI but its description doesn't show it (docs/design-rules.md
 * §3): for the website and for the phone app, each needs a screenshot in its column of the
 * Screenshots table, or "Web: no change" / "App: no change" (or "No UI change") there. The
 * screenshots must also show the feature in use: a UI change either sets up its state in the demo
 * seed or a Maestro flow, or says in a `Demo data:` line what in the existing demo data shows it.
 *
 *   pnpm pr:screenshots:check 86
 *   pnpm pr:screenshots:check 86 --wait-for-app <head sha>
 *
 * With --wait-for-app, a missing app screenshot first waits (up to 45 minutes) for the Mobile smoke
 * test on that commit to finish, since it adds them, then reads the description again.
 * The PR screenshots workflow runs it after its web job, and again whenever the description is
 * edited.
 */
import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { checkDemoState, checkScreenshots, isAppUi, isWebUi } from './pr-screenshots-lib.mjs';

const args = process.argv.slice(2);
const waitIndex = args.indexOf('--wait-for-app');
const headSha = waitIndex >= 0 ? args.splice(waitIndex, 2)[1] : undefined;
const pr = args[0] ?? process.env.PR;
if (!pr) {
  console.error('Usage: pnpm pr:screenshots:check <PR number> [--wait-for-app <head sha>]');
  process.exit(1);
}
const run = (cmdArgs) =>
  execFileSync('gh', cmdArgs, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }).trim();
const repo =
  process.env.GITHUB_REPOSITORY ||
  run(['repo', 'view', '--json', 'nameWithOwner', '-q', '.nameWithOwner']);
const files = run(['api', '--paginate', `repos/${repo}/pulls/${pr}/files`, '-q', '.[].filename'])
  .split('\n')
  .filter(Boolean);
const readBody = () => run(['api', `repos/${repo}/pulls/${pr}`, '-q', '.body // ""']);

let problems = checkScreenshots({ files, body: readBody() });
if (headSha && problems.some((p) => p.platform === 'app')) {
  console.log('No app screenshots yet: waiting for the Mobile smoke test on this commit…');
  const deadline = Date.now() + 45 * 60_000;
  for (;;) {
    const states = run([
      'api',
      `repos/${repo}/actions/workflows/mobile-e2e.yml/runs?head_sha=${headSha}&event=pull_request`,
      '-q',
      '.workflow_runs[].status',
    ])
      .split('\n')
      .filter(Boolean);
    if (states.length > 0 && states.every((s) => s === 'completed')) break;
    if (Date.now() > deadline) {
      console.log('Gave up waiting after 45 minutes.');
      break;
    }
    await sleep(30_000);
  }
  problems = checkScreenshots({ files, body: readBody() });
}
problems.push(...checkDemoState({ files, body: readBody() }));

const changed = [files.some(isWebUi) && 'website', files.some(isAppUi) && 'phone app'].filter(
  Boolean,
);
const summary = problems.length
  ? `### ❌ Screenshots missing or not showing the feature\n\n${problems.map((p) => `- ${p.message}`).join('\n')}\n\nSee docs/design-rules.md §3.`
  : changed.length
    ? `### ✅ Screenshots (or "no change") and the demo state given for the ${changed.join(' and ')}`
    : '### ✅ No UI change: no screenshots needed';
console.log(summary);
if (process.env.GITHUB_STEP_SUMMARY)
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${summary}\n`);
if (problems.length) process.exitCode = 1;
