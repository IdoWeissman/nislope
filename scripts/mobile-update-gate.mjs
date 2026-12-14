#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { REQUIRED_CHECKS, checkState, gate } from './mobile-update-lib.mjs';

const { SHA, GITHUB_REPOSITORY: REPO } = process.env;
const hasToken = Boolean(process.env.EXPO_TOKEN);

const run = (cmd, args, opts = {}) =>
  execFileSync(cmd, args, {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'inherit'],
    ...opts,
  }).trim();
const git = (...args) => run('git', args);
const files = (range) => git('diff', '--name-only', range).split('\n').filter(Boolean);
// `update:view` takes no --non-interactive; it never prompts.
function eas(...args) {
  const flags = ['--json', ...(args[0] === 'update:view' ? [] : ['--non-interactive'])];
  try {
    return JSON.parse(
      run('eas', [...args, ...flags], { cwd: 'apps/mobile', stdio: ['ignore', 'pipe', 'pipe'] }),
    );
  } catch (error) {
    process.stderr.write(error.stderr ?? '');
    throw error;
  }
}

function output(values) {
  const lines = Object.entries(values).map(([k, v]) => `${k}<<EOF\n${v}\nEOF\n`);
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, lines.join(''));
}
function summary(text) {
  console.log(text);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${text}\n`);
}
function skip(detail) {
  summary(`### No app update published\n\n${detail}`);
  output({ publish: 'false', wait_for_api: 'false', message: '' });
  process.exit(0);
}

function lastPublishedCommit() {
  if (!hasToken) return null;
  let list;
  try {
    list = eas('update:list', '--branch', 'production', '--limit', '1');
  } catch (error) {
    // EAS creates the branch with the first update, so before it there is nothing published.
    if (/Could not find branch/.test(error.stderr ?? '')) return null;
    throw error;
  }
  const group = list.currentPage?.[0]?.group;
  if (!group) return null;
  const commit = eas('update:view', group)?.[0]?.gitCommitHash;
  if (!commit) return null;
  try {
    git('merge-base', '--is-ancestor', commit, SHA);
    return commit;
  } catch {
    return null;
  }
}

function checks() {
  const runs = JSON.parse(
    run('gh', ['api', `repos/${REPO}/actions/runs?head_sha=${SHA}&event=push&per_page=100`]),
  ).workflow_runs;
  const states = {};
  for (const [workflow, jobName] of Object.entries(REQUIRED_CHECKS)) {
    const latest = runs
      .filter((r) => r.name === workflow)
      .sort((a, b) => b.run_attempt - a.run_attempt || b.id - a.id)[0];
    if (!latest) continue;
    const jobs = JSON.parse(
      run('gh', ['api', `repos/${REPO}/actions/runs/${latest.id}/jobs?per_page=100`]),
    ).jobs;
    states[workflow] = checkState(jobs.find((j) => j.name === jobName));
  }
  return states;
}

const base = lastPublishedCommit() ?? git('rev-parse', `${SHA}^1`);
const decision = gate({
  hasToken,
  filesSinceLastUpdate: files(`${base}..${SHA}`),
  filesOnMainAfter: files(`${SHA}..origin/main`),
  checks: hasToken ? checks() : {},
});
if (decision.kind === 'skip') skip(decision.detail);

const fingerprint = run('pnpm', ['--silent', '--filter', '@nislope/mobile', 'fingerprint:print']);
const builds = eas(
  'build:list',
  '--platform',
  'android',
  '--build-profile',
  'production',
  '--status',
  'finished',
  '--runtime-version',
  fingerprint,
  '--limit',
  '1',
);
if (!builds.length)
  skip(
    `Native code changed (fingerprint \`${fingerprint}\` matches no production build). ` +
      'Phones get this change with the next store release.',
  );

// A GitHub merge commit says "Merge pull request #n from …"; the PR's title is its body.
const subject = git('log', '-1', '--format=%s', SHA);
const message = subject.startsWith('Merge pull request')
  ? `${git('log', '-1', '--format=%b', SHA).split('\n')[0] || subject} (${subject.match(/#\d+/)?.[0] ?? ''})`
  : subject;
summary(
  `### Publishing an app update\n\n${message} (\`${SHA.slice(0, 7)}\`, since \`${base.slice(0, 7)}\`), fingerprint \`${fingerprint}\`` +
    (decision.waitForApi ? '\n\nThe API changed too: waiting for Render to deploy it first.' : ''),
);
output({ publish: 'true', wait_for_api: String(decision.waitForApi), message });
