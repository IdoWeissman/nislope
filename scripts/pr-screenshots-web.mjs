#!/usr/bin/env node
/**
 * Takes the web screenshots for a pull request: the screens its change shows, at 1440×900 and
 * 390×844, saved as `<screen>.web-desktop.png` / `<screen>.web-mobile.png` for
 * `pnpm pr:screenshots`. Run by the PR screenshots workflow; works locally too.
 *
 *   pnpm pr:screenshots:web                     # screens for this branch's changes vs origin/main
 *   pnpm pr:screenshots:web --pr 86             # the PR's changed files and its `Screens:` lines
 *   pnpm pr:screenshots:web --path /settings/ai # add screens (`:trip` and `:booking` work)
 *
 * Which screens: a changed page shows its own screen; a change to shared UI (components, styles)
 * shows the main screens; a `Screens: /route, /route` line in the PR description adds any route,
 * query strings included. Dialogs that only open on a click need a script of their own.
 * Needs the app running (`pnpm dev`) with a seeded database; files go to qa-output/pr/.
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { BASE, discover, launch, signIn } from './qa-lib.mjs';
import { isPublicScreen, screenName, webScreens } from './pr-screenshots-lib.mjs';

const args = process.argv.slice(2);
const values = (name) => args.flatMap((a, i) => (a === `--${name}` ? [args[i + 1]] : []));
const pr = values('pr')[0];
const OUT = values('out')[0] ?? 'qa-output/pr';
const VIEWPORTS = {
  'web-desktop': { width: 1440, height: 900 },
  'web-mobile': { width: 390, height: 844 },
};

const run = (cmd, cmdArgs) =>
  execFileSync(cmd, cmdArgs, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }).trim();

let files;
let body = '';
if (pr) {
  const repo =
    process.env.GITHUB_REPOSITORY ||
    run('gh', ['repo', 'view', '--json', 'nameWithOwner', '-q', '.nameWithOwner']);
  files = run('gh', ['api', '--paginate', `repos/${repo}/pulls/${pr}/files`, '-q', '.[].filename'])
    .split('\n')
    .filter(Boolean);
  body = run('gh', ['api', `repos/${repo}/pulls/${pr}`, '-q', '.body // ""']);
} else {
  files = run('git', ['diff', '--name-only', 'origin/main...HEAD']).split('\n').filter(Boolean);
}

const screens = [...webScreens(files, body), ...values('path')];
if (screens.length === 0) {
  console.log('No web screens to take: the change has no web UI and names no Screens.');
  process.exit(0);
}

mkdirSync(OUT, { recursive: true });
const browser = await launch();
let taken = 0;
try {
  for (const [view, viewport] of Object.entries(VIEWPORTS)) {
    const signedIn = await (await browser.newContext({ viewport })).newPage();
    const signedOut = await (await browser.newContext({ viewport })).newPage();
    await signIn(signedIn);
    const ids = await discover(signedIn);
    for (const route of screens) {
      if ((route.includes(':trip') && !ids.trip) || (route.includes(':booking') && !ids.booking)) {
        console.log(`– ${route}: the demo data has no trip or booking for it`);
        continue;
      }
      const page = isPublicScreen(route) ? signedOut : signedIn;
      const path = route.replace(/:trip/g, ids.trip ?? '').replace(/:booking/g, ids.booking ?? '');
      await page.goto(BASE + path);
      await page.waitForLoadState('networkidle').catch(() => undefined);
      await page.waitForTimeout(500);
      const file = `${OUT}/${screenName(route)}.${view}.png`;
      await page.screenshot({ path: file });
      console.log(`✔ ${route} (${view}) → ${file}`);
      taken++;
    }
  }
} finally {
  await browser.close();
}
console.log(`\n${taken} screenshots in ${OUT}/`);
if (taken === 0) process.exitCode = 1;
