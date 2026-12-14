import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

const GATE = new URL('./mobile-update-gate.mjs', import.meta.url).pathname;

function tool(dir, name, body) {
  const path = join(dir, name);
  writeFileSync(path, `#!/bin/sh\n${body}\n`);
  chmodSync(path, 0o755);
}

function setup({ published = null, buildMatches = true, checks = 'success' } = {}) {
  const repo = mkdtempSync(join(tmpdir(), 'gate-'));
  const bin = join(repo, '.bin');
  mkdirSync(bin);
  const git = (...a) => execFileSync('git', a, { cwd: repo, encoding: 'utf8' }).trim();
  git('init', '-q', '-b', 'main');
  git('config', 'user.email', 't@t');
  git('config', 'user.name', 't');
  mkdirSync(join(repo, 'apps/mobile/src'), { recursive: true });
  writeFileSync(join(repo, 'apps/mobile/src/a.ts'), '1');
  git('add', '.');
  git('commit', '-qm', 'base');
  const base = git('rev-parse', 'HEAD');
  git('switch', '-qc', 'feature');
  writeFileSync(join(repo, 'apps/mobile/src/a.ts'), '2');
  git('commit', '-qam', 'feat: change a');
  git('switch', '-q', 'main');
  git(
    'merge',
    '-q',
    '--no-ff',
    'feature',
    '-m',
    'Merge pull request #7 from me/feature',
    '-m',
    'Show the new total',
  );
  const sha = git('rev-parse', 'HEAD');
  git('update-ref', 'refs/remotes/origin/main', sha);

  const lastCommit = published === 'base' ? base : published === 'no-branch' ? null : published;
  // eas-cli 28: update:view has no --non-interactive flag and fails on unknown flags.
  tool(
    bin,
    'eas',
    `echo "$*" >> "${repo}/eas.log"
case "$1" in
  update:list) ${
    published === 'no-branch'
      ? `echo 'Could not find branch "production"' >&2; echo '    Error: update:list command failed.' >&2; exit 1`
      : lastCommit
        ? `echo '{"name":"production","currentPage":[{"group":"g1"}]}'`
        : `echo '{"currentPage":[]}'`
  };;
  update:view) case "$*" in *--non-interactive*) echo "Nonexistent flag: --non-interactive" >&2; exit 2;; esac
    echo '[{"id":"u1","group":"g1","gitCommitHash":"${lastCommit}"}]';;
  build:list) ${buildMatches ? `echo '[{"id":"b1"}]'` : `echo '[]'`};;
esac`,
  );
  tool(
    bin,
    'gh',
    `case "$2" in
  *actions/runs\\?*) echo '{"workflow_runs":[{"id":1,"name":"CI","run_attempt":1},{"id":2,"name":"Mobile smoke test","run_attempt":1}]}';;
  */runs/1/jobs*) echo '{"jobs":[{"name":"check","status":"completed","conclusion":"${checks}"}]}';;
  */runs/2/jobs*) echo '{"jobs":[{"name":"smoke","status":"completed","conclusion":"success"},{"name":"Mobile smoke test","status":"completed","conclusion":"success"}]}';;
esac`,
  );
  tool(bin, 'pnpm', 'echo fp123');

  const out = join(repo, 'out.txt');
  const res = spawnSync('node', [GATE], {
    cwd: repo,
    encoding: 'utf8',
    env: {
      ...process.env,
      PATH: `${bin}:${process.env.PATH}`,
      SHA: sha,
      EXPO_TOKEN: 'x',
      GITHUB_REPOSITORY: 'o/r',
      GITHUB_OUTPUT: out,
      GITHUB_STEP_SUMMARY: join(repo, 'summary.md'),
    },
  });
  const read = (f) => {
    try {
      return readFileSync(join(repo, f), 'utf8');
    } catch {
      return '';
    }
  };
  return { res, output: read('out.txt'), summary: read('summary.md'), easLog: read('eas.log') };
}

test('publishes a merged app change with the PR title as the message', () => {
  const { res, output } = setup();
  assert.equal(res.status, 0, res.stderr);
  assert.match(output, /publish<<EOF\ntrue\nEOF/);
  assert.match(output, /wait_for_api<<EOF\nfalse\nEOF/);
  assert.match(output, /message<<EOF\nShow the new total \(#7\)\nEOF/);
});

test('reads the last published commit with the flags eas-cli accepts', () => {
  const { res, output, easLog } = setup({ published: 'base' });
  assert.equal(res.status, 0, res.stderr);
  assert.match(easLog, /^update:view g1 --json$/m);
  assert.match(output, /publish<<EOF\ntrue/);
});

test('treats a missing production branch as nothing published yet', () => {
  const { res, output } = setup({ published: 'no-branch' });
  assert.equal(res.status, 0, res.stderr);
  assert.match(output, /publish<<EOF\ntrue/);
});

test('skips when the fingerprint matches no production build', () => {
  const { res, output, summary } = setup({ buildMatches: false });
  assert.equal(res.status, 0, res.stderr);
  assert.match(output, /publish<<EOF\nfalse/);
  assert.match(summary, /fp123.*matches no production build/);
});

test('skips when CI failed on the commit', () => {
  const { output, summary } = setup({ checks: 'failure' });
  assert.match(output, /publish<<EOF\nfalse/);
  assert.match(summary, /Didn't pass on this commit: CI/);
});
