#!/usr/bin/env node
// Sign in: a signed-out visit to a private page goes to /sign-in?next=..., the demo email and
// password sign in, and you land back on that page. Usage: node .claude/skills/verify-nislope/journeys/sign-in.mjs [mobile|desktop]
import { openSession } from '../scripts/session.mjs';

const viewport = process.argv[2] ?? 'desktop';
const s = await openSession({ run: 'sign-in', viewport, signedIn: false });
const { page } = s;
let verdict = 'fail';
try {
  await page.goto(`${s.base}/settings`);
  await page.waitForURL(/\/sign-in\?next=%2Fsettings/);
  await page.getByLabel('Email').fill('demo@nislope.app');
  await page.locator('input[autocomplete="current-password"]').fill('nislope-demo');
  await s.shot('01-filled');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.waitForURL(`${s.base}/settings`);
  await s.shot('02-signed-in');
  const { me } = await s.gql('{ me { email } }');
  if (me?.email !== 'demo@nislope.app') throw new Error(`me is ${JSON.stringify(me)}`);
  s.note('me', me);
  verdict = 'pass';
} catch (e) {
  await s.shot('error').catch(() => undefined);
  s.note('error', String(e));
} finally {
  const { dir, problems } = await s.close(verdict);
  console.log(`${verdict.toUpperCase()} sign-in (${viewport}). Evidence: ${dir}`);
  if (problems.length) console.log(problems.join('\n'));
  process.exitCode = verdict === 'pass' && !problems.length ? 0 : 1;
}
