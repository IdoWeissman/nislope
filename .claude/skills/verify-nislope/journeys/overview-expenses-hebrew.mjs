#!/usr/bin/env node
// Overview and Expenses in Hebrew (one page view each with ?lang=he, nothing saved): the pages
// turn right to left, their words are Hebrew, and the Add expense form and Spending stats open.
// Usage: node .claude/skills/verify-nislope/journeys/overview-expenses-hebrew.mjs [mobile|desktop]
import { openSession } from '../scripts/session.mjs';

const viewport = process.argv[2] ?? 'desktop';
const s = await openSession({ run: 'overview-expenses-hebrew', viewport });
const { page } = s;
let verdict = 'fail';
try {
  const { trips } = await s.gql('{ trips { id } }');
  const trip = trips[0].id;

  await page.goto(`${s.base}/trips/${trip}/overview?lang=he`);
  await page.getByText('היתרה שלך').first().waitFor();
  const dir = await page.evaluate(() => document.documentElement.dir);
  if (dir !== 'rtl') throw new Error(`page direction is ${dir}`);
  await s.shot('01-overview-hebrew');

  await page.goto(`${s.base}/trips/${trip}/expenses?lang=he&stats=open`);
  await page.getByRole('heading', { name: 'הוצאות', exact: true }).first().waitFor();
  await page.getByText('נתוני הוצאות').first().waitFor();
  await s.shot('02-expenses-hebrew');

  await page.getByRole('button', { name: 'הוספת הוצאה' }).first().click();
  await page.getByRole('dialog', { name: 'הוצאה חדשה' }).waitFor();
  await s.shot('03-add-expense-hebrew');
  await page.keyboard.press('Escape');

  await page.goto(`${s.base}/trips/${trip}/expenses?lang=he&tab=mine`);
  await page.getByText('ההוצאות שלי').first().waitFor();
  await s.shot('04-expenses-mine-hebrew');
  verdict = 'pass';
} catch (e) {
  await s.shot('error').catch(() => undefined);
  s.note('error', String(e));
} finally {
  const { dir, problems } = await s.close(verdict);
  console.log(`${verdict.toUpperCase()} overview-expenses-hebrew (${viewport}). Evidence: ${dir}`);
  if (problems.length) console.log(problems.join('\n'));
  process.exitCode = verdict === 'pass' && !problems.length ? 0 : 1;
}
