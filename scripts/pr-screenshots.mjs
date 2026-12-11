#!/usr/bin/env node
/**
 * Puts a change's screenshots on the pull request: `gh` can't upload images, so this pushes them to
 * the `pr-screenshots` branch (one folder per git branch; the working tree is untouched) and
 * prints a Markdown table for the PR description's "Screenshots" section.
 *
 *   pnpm pr:screenshots qa-output/pr            # prints the table
 *   pnpm pr:screenshots qa-output/pr --pr 85    # also puts it into PR #85's description
 *   pnpm pr:screenshots qa-output/pr --replace  # drops the branch's earlier screenshots first
 *   pnpm pr:screenshots qa-output/pr --dry-run  # builds the commit, prints the table, pushes nothing
 *
 * Name the files `<screen>.<view>.png`, view being `web-desktop` (1440×900), `web-mobile`
 * (390×844) or `app` (the phone app). For example: `add-expense.web-desktop.png`,
 * `add-expense.web-mobile.png`, `add-expense.app.png`. Other PNGs are listed below the table.
 *
 * New files are added to the ones already uploaded for the branch (a file with the same name is
 * replaced), and the table shows all of them: the PR screenshots workflow adds the web ones, a
 * person adds the app ones, and neither wipes the other's.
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
const option = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args.splice(i, 2)[1] : undefined;
};
const flag = (name) => {
  const i = args.indexOf(name);
  return i >= 0 && args.splice(i, 1).length > 0;
};
const pr = option('--pr');
const dryRun = flag('--dry-run');
const replace = flag('--replace');
const dir = args[0];
if (!dir) {
  console.error(
    'Usage: pnpm pr:screenshots <folder of PNGs> [--pr <number>] [--replace] [--dry-run]',
  );
  process.exit(1);
}

const run = (cmd, cmdArgs, env) =>
  execFileSync(cmd, cmdArgs, {
    encoding: 'utf8',
    env: { ...process.env, ...env },
    stdio: ['ignore', 'pipe', 'pipe'],
    maxBuffer: 64 * 1024 * 1024,
  }).trim();
const git = (gitArgs, env) => run('git', gitArgs, env);

const files = readdirSync(dir)
  .filter((f) => f.toLowerCase().endsWith('.png'))
  .sort();
if (files.length === 0) {
  console.error(`No PNG files in ${dir}`);
  process.exit(1);
}

// In GitHub Actions the checkout is a detached merge commit: the PR's branch is GITHUB_HEAD_REF.
const source = process.env.GITHUB_HEAD_REF || git(['rev-parse', '--abbrev-ref', 'HEAD']);
const folder = source.replace(/[^\w.-]+/g, '-');
const repo =
  process.env.GITHUB_REPOSITORY ||
  run('gh', ['repo', 'view', '--json', 'nameWithOwner', '-q', '.nameWithOwner']);

/** Builds the commit with a temporary index, so the working tree and the real index stay as they are. */
function buildCommit() {
  const tmp = mkdtempSync(join(tmpdir(), 'pr-screenshots-'));
  const env = { GIT_INDEX_FILE: join(tmp, 'index') };
  let parent = '';
  try {
    git(['fetch', '-q', '--depth', '1', 'origin', BRANCH]);
    parent = git(['rev-parse', 'FETCH_HEAD']);
  } catch {
    // The branch doesn't exist yet.
  }
  try {
    if (parent) {
      git(['read-tree', parent], env);
      if (replace) git(['rm', '-q', '-r', '--cached', '--ignore-unmatch', `${folder}/`], env);
    } else {
      writeFileSync(
        join(tmp, 'README.md'),
        '# PR screenshots\n\nWritten by `pnpm pr:screenshots` and the PR screenshots workflow: one folder per branch. Nothing here is code.\n',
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
    return { commit, tree };
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

let built = buildCommit();
if (!dryRun) {
  for (let attempt = 1; ; attempt++) {
    try {
      git(['push', '-q', 'origin', `${built.commit}:refs/heads/${BRANCH}`]);
      break;
    } catch (err) {
      // Another branch's screenshots were pushed first: rebuild on top of them (other folders).
      if (attempt === 3) throw err;
      built = buildCommit();
    }
  }
}

// The branch as it is now: the website's and the app's workflows can upload at the same time, and
// the table should show both.
if (!dryRun) {
  git(['fetch', '-q', '--depth', '1', 'origin', BRANCH]);
  const latest = git(['rev-parse', 'FETCH_HEAD']);
  built = { commit: latest, tree: git(['rev-parse', `${latest}^{tree}`]) };
}

// Every screenshot of this branch, the earlier uploads included.
const uploaded = git(['ls-tree', '--name-only', built.tree, `${folder}/`])
  .split('\n')
  .filter((f) => f.toLowerCase().endsWith('.png'))
  .map((f) => f.slice(folder.length + 1))
  .sort();

// Pin the URLs to the commit, so a later run doesn't change an older PR's images.
const url = (file) =>
  `https://raw.githubusercontent.com/${repo}/${built.commit}/${folder}/${encodeURIComponent(file)}`;
const img = (file, width, alt) => `<img src="${url(file)}" width="${width}" alt="${alt}">`;
const screens = new Map();
const other = [];
for (const file of uploaded) {
  const match = /^(.+)\.(web-desktop|web-mobile|app)\.png$/i.exec(file);
  if (!match) {
    other.push(file);
    continue;
  }
  const [, screen, view] = match;
  if (!screens.has(screen)) screens.set(screen, {});
  screens.get(screen)[view.toLowerCase()] = file;
}

const lines = [START, ''];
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
lines.push('', END);
const table = lines.join('\n');

if (pr && !dryRun) {
  const body = run('gh', ['api', `repos/${repo}/pulls/${pr}`, '-q', '.body // ""']);
  const start = body.indexOf(START);
  const end = body.indexOf(END);
  const heading = /^## Screenshots.*$/m;
  let next;
  if (start >= 0 && end > start) {
    // The PR template wraps its empty table in the markers.
    next = body.slice(0, start) + table + body.slice(end + END.length);
  } else if (heading.test(body)) {
    next = body.replace(heading, (line) => `${line}\n\n${table}\n`);
  } else {
    next = `${body.trimEnd()}\n\n## Screenshots\n\n${table}\n`;
  }
  const bodyFile = join(tmpdir(), `pr-${pr}-body.md`);
  writeFileSync(bodyFile, next);
  run('gh', ['api', '-X', 'PATCH', `repos/${repo}/pulls/${pr}`, '-F', `body=@${bodyFile}`]);
  rmSync(bodyFile, { force: true });
  console.log(`Screenshots added to PR #${pr} (${uploaded.length} images).`);
} else {
  console.log(table);
}
