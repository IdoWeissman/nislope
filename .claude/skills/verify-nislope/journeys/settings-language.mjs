#!/usr/bin/env node
// Settings: switch the language to Hebrew, prove the page turns right to left and the account
// keeps it, look at Your trips and a trip in Hebrew, then put the old value back.
// Usage: node .claude/skills/verify-nislope/journeys/settings-language.mjs [mobile|desktop]
import { openSession } from '../scripts/session.mjs';

const viewport = process.argv[2] ?? 'desktop';
const s = await openSession({ run: 'settings-language', viewport });
const { page } = s;
let before;
let verdict = 'fail';
try {
  ({ me: before } = await s.gql('{ me { language } }'));
  s.note('before', before);
  await page.goto(`${s.base}/settings`);
  await page.getByLabel('Language').click();
  await page.getByRole('option', { name: 'עברית' }).click();
  await page.getByRole('button', { name: 'Save changes' }).click();
  await page.getByText('ההגדרות נשמרו.').waitFor();
  const dir = await page.evaluate(() => document.documentElement.dir);
  if (dir !== 'rtl') throw new Error(`page direction is ${dir}`);
  await page.getByRole('heading', { name: 'הגדרות' }).waitFor();
  await s.shot('01-settings-hebrew');
  const { me } = await s.gql('{ me { language } }');
  if (me.language !== 'HE') throw new Error(`language is ${me.language}`);
  s.note('after', me);

  await page.getByRole('link', { name: 'הטיולים שלך' }).click();
  await page.getByRole('heading', { name: 'הטיולים שלך' }).waitFor();
  await s.shot('02-trips-hebrew');

  const { trips } = await s.gql('{ trips { id } }');
  await page.goto(`${s.base}/trips/${trips[0].id}/overview`);
  await page.getByRole('navigation', { name: 'אזורי הטיול' }).first().waitFor();
  await s.shot('03-trip-shell-hebrew');

  // A reload keeps Hebrew (kept in the browser and on the account).
  await page.reload();
  await page.getByRole('navigation', { name: 'אזורי הטיול' }).first().waitFor();
  verdict = 'pass';
} catch (e) {
  await s.shot('error').catch(() => undefined);
  s.note('error', String(e));
} finally {
  if (before)
    await s
      .gql('mutation($l: Language) { updateProfile(input: { language: $l }) { id } }', {
        l: before.language,
      })
      .catch((e) => s.note('restore failed', String(e)));
  await page.evaluate(() => localStorage.removeItem('nislope.language')).catch(() => undefined);
  const { dir, problems } = await s.close(verdict);
  console.log(`${verdict.toUpperCase()} settings-language (${viewport}). Evidence: ${dir}`);
  if (problems.length) console.log(problems.join('\n'));
  process.exitCode = verdict === 'pass' && !problems.length ? 0 : 1;
}
