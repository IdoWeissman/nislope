#!/usr/bin/env node
/**
 * Puts a change's screenshots on the pull request: `gh` can't upload images, so this pushes them to
 * the `pr-screenshots` branch (one folder per git branch, replaced on every run, the working tree
 * untouched) and prints a Markdown table for the PR description's "Screenshots" section.
 *
 *   pnpm pr:screenshots qa-output/pr            # prints the table
 *   pnpm pr:screenshots qa-output/pr --pr 85    # also puts it into PR #85's description
 *   pnpm pr:screenshots qa-output/pr --dry-run  # builds the commit, prints the table, pushes nothing
 *
 * Name the files `<screen>.<view>.png`, view being `web-desktop` (1440×900), `web-mobile`
 * (390×844) or `app` (the phone app). For example: `add-expense.web-desktop.png`,
 * `add-expense.web-mobile.png`, `add-expense.app.png`. Other PNGs are listed below the table.
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';

const BRANCH = 'pr-screenshots';
const VIEWS = [
  ['web-desktop', 'Web · desktop', 480],
  ['web-mobile', 'Web · 390px', 240],
  ['app', 'App', 240],
];
const START = '<!-- pr-screenshots:start -->';
const END = '<!-- pr-screenshots:end -->';

const args = process.argv.slice(2);
const prIndex = args.indexOf('--pr');
const pr = prIndex >= 0 ? args.splice(prIndex, 2)[1] : undefined;
const dryRunIndex = args.indexOf('--dry-run');
const dryRun = dryRunIndex >= 0 && args.splice(dryRunIndex, 1).length > 0;
const dir = args[0];
if (!dir) {
  console.error('Usage: pnpm pr:screenshots <folder of PNGs> [--pr <number>] [--dry-run]');
  process.exit(1);
}

const git = (gitArgs, env) =>
  execFileSync('git', gitArgs, {
    encoding: 'utf8',
    env: { ...process.env, ...env },
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim();

const files = readdirSync(dir)
  .filter((f) => f.toLowerCase().endsWith('.png'))
  .sort();
if (files.length === 0) {
  console.error(`No PNG files in ${dir}`);
  process.exit(1);
}

const source = git(['rev-parse', '--abbrev-ref', 'HEAD']);
const folder = source.replace(/[^\w.-]+/g, '-');
const repo = execFileSync(
  'gh',
  ['repo', 'view', '--json', 'nameWithOwner', '-q', '.nameWithOwner'],
  {
    encoding: 'utf8',
  },
).trim();

// Build the commit with a temporary index, so the working tree and the real index stay as they are.
const tmp = mkdtempSync(join(tmpdir(), 'pr-screenshots-'));
const env = { GIT_INDEX_FILE: join(tmp, 'index') };
let parent = '';
try {
  git(['fetch', '-q', '--depth', '1', 'origin', BRANCH]);
  parent = git(['rev-parse', 'FETCH_HEAD']);
  git(['read-tree', parent], env);
  git(['rm', '-q', '-r', '--cached', '--ignore-unmatch', `${folder}/`], env);
} catch {
  // The branch doesn't exist yet: start it with a README.
  writeFileSync(
    join(tmp, 'README.md'),
    '# PR screenshots\n\nWritten by `pnpm pr:screenshots`: one folder per branch, replaced on every run. Nothing here is code.\n',
  );
  const readme = git(['hash-object', '-w', join(tmp, 'README.md')]);
  git(['update-index', '--add', '--cacheinfo', `100644,${readme},README.md`], env);
}
for (const file of files) {
  const blob = git(['hash-object', '-w', resolve(dir, file)]);
  git(['update-index', '--add', '--cacheinfo', `100644,${blob},${folder}/${file}`], env);
}
const tree = git(['write-tree'], env);
const commit = git([
  'commit-tree',
  tree,
  ...(parent ? ['-p', parent] : []),
  '-m',
  `Screenshots for ${source}`,
]);
if (!dryRun) git(['push', '-q', 'origin', `${commit}:refs/heads/${BRANCH}`]);
rmSync(tmp, { recursive: true, force: true });

// Pin the URLs to the commit, so a later run doesn't change an older PR's images.
const url = (file) => `https://raw.githubusercontent.com/${repo}/${commit}/${folder}/${file}`;
const img = (file, width, alt) => `<img src="${url(file)}" width="${width}" alt="${alt}">`;
const screens = new Map();
const other = [];
for (const file of files) {
  const match = /^(.+)\.(web-desktop|web-mobile|app)\.png$/i.exec(file);
  if (!match) {
    other.push(file);
    continue;
  }
  const [, screen, view] = match;
  if (!screens.has(screen)) screens.set(screen, {});
  screens.get(screen)[view.toLowerCase()] = file;
}

const lines = [START];
if (screens.size > 0) {
  lines.push(`| Screen | ${VIEWS.map(([, label]) => label).join(' | ')} |`);
  lines.push(`|---|${VIEWS.map(() => '---').join('|')}|`);
  for (const [screen, views] of screens) {
    const name = screen.replace(/[-_]+/g, ' ');
    const cells = VIEWS.map(([view, label, width]) =>
      views[view] ? img(views[view], width, `${name}, ${label}`) : '—',
    );
    lines.push(`| ${name} | ${cells.join(' | ')} |`);
  }
}
for (const file of other) lines.push('', img(file, 480, basename(file, '.png')));
lines.push(END);
const table = lines.join('\n');

if (pr && !dryRun) {
  const body = execFileSync('gh', ['pr', 'view', pr, '--json', 'body', '-q', '.body'], {
    encoding: 'utf8',
  });
  const start = body.indexOf(START);
  const end = body.indexOf(END);
  // The PR template wraps its empty table in the markers; a body without them gets a new section.
  const next =
    start >= 0 && end > start
      ? body.slice(0, start) + table + body.slice(end + END.length)
      : `${body.trimEnd()}\n\n## Screenshots\n\n${table}\n`;
  const bodyFile = join(tmpdir(), `pr-${pr}-body.md`);
  writeFileSync(bodyFile, next);
  execFileSync('gh', ['pr', 'edit', pr, '--body-file', bodyFile], { stdio: 'inherit' });
  rmSync(bodyFile, { force: true });
  console.log(`Screenshots added to PR #${pr}.`);
} else {
  console.log(table);
}
