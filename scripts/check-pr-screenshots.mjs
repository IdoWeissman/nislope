#!/usr/bin/env node
/**
 * Fails when a pull request changes UI but its description doesn't show it (docs/design-rules.md
 * §3): for the website and for the phone app, each needs a screenshot in its column of the
 * Screenshots table, or "Web: no change" / "App: no change" (or "No UI change") there.
 *
 *   pnpm pr:screenshots:check 86
 *
 * The PR screenshots workflow runs it after it has added the web screenshots, and again whenever
 * the description is edited.
 */
import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { checkScreenshots, isAppUi, isWebUi } from './pr-screenshots-lib.mjs';

const pr = process.argv[2] ?? process.env.PR;
if (!pr) {
  console.error('Usage: pnpm pr:screenshots:check <PR number>');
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
const body = run(['api', `repos/${repo}/pulls/${pr}`, '-q', '.body // ""']);

const changed = [files.some(isWebUi) && 'website', files.some(isAppUi) && 'phone app'].filter(
  Boolean,
);
const problems = checkScreenshots({ files, body });
const summary = problems.length
  ? `### ❌ Screenshots missing\n\n${problems.map((p) => `- ${p}`).join('\n')}\n\nSee docs/design-rules.md §3.`
  : changed.length
    ? `### ✅ Screenshots shown for the ${changed.join(' and ')}`
    : '### ✅ No UI change: no screenshots needed';
console.log(summary);
if (process.env.GITHUB_STEP_SUMMARY)
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${summary}\n`);
if (problems.length) process.exitCode = 1;
