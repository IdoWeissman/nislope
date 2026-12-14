#!/usr/bin/env node
// Settings: the demo account's name is locked; change Your currency, save, prove it in the API,
// then put the old value back. Usage: node .claude/skills/verify-nislope/journeys/settings-currency.mjs [mobile|desktop]
import { openSession } from '../scripts/session.mjs';

const viewport = process.argv[2] ?? 'desktop';
const s = await openSession({ run: 'settings-currency', viewport });
const { page } = s;
let before;
let verdict = 'fail';
const pick = async (option) => {
  await page.getByLabel('Your currency').click();
  await page.getByRole('option', { name: option }).click();
  await page.getByRole('button', { name: 'Save changes' }).click();
  await page.getByText('Settings saved.').waitFor();
};
try {
  ({ me: before } = await s.gql('{ me { name homeCurrency } }'));
  s.note('before', before);
  await page.goto(`${s.base}/`);
  await page.getByRole('link', { name: 'Settings' }).click();
  await page.waitForURL(`${s.base}/settings`);
  if (!(await page.getByLabel('Name').isDisabled())) throw new Error('demo name field is editable');
  const target = before.homeCurrency === 'USD' ? 'GBP' : 'USD';
  await pick(new RegExp(`^${target}`));
  await s.shot('01-saved');
  const { me } = await s.gql('{ me { homeCurrency } }');
  if (me.homeCurrency !== target) throw new Error(`homeCurrency is ${me.homeCurrency}`);
  s.note('after', me);
  verdict = 'pass';
} catch (e) {
  await s.shot('error').catch(() => undefined);
  s.note('error', String(e));
} finally {
  if (before)
    await s
      .gql('mutation($c: String) { updateProfile(input: { homeCurrency: $c }) { id } }', { c: before.homeCurrency })
      .catch((e) => s.note('restore failed', String(e)));
  const { dir, problems } = await s.close(verdict);
  console.log(`${verdict.toUpperCase()} settings-currency (${viewport}). Evidence: ${dir}`);
  if (problems.length) console.log(problems.join('\n'));
  process.exitCode = verdict === 'pass' && !problems.length ? 0 : 1;
}
