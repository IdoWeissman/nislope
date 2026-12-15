#!/usr/bin/env node
// Expenses · Mine: open the Mine tab, add a personal expense from it (the form starts on
// Personal, with no Paid by or split), prove it's listed on Mine and stored as personal but never
// in the group's list, then delete it so the demo data stays as it was.
// Usage: node .claude/skills/verify-nislope/journeys/personal-expense.mjs [mobile|desktop]
import { openSession } from '../scripts/session.mjs';

const viewport = process.argv[2] ?? 'desktop';
const s = await openSession({ run: 'personal-expense', viewport });
const { page } = s;
const description = `Verify souvenir ${Date.now()}`;
let verdict = 'fail';
try {
  const { trips } = await s.gql('{ trips { id name } }');
  const trip = trips[0];
  s.note('trip', trip);
  await page.goto(`${s.base}/trips/${trip.id}/expenses?tab=mine`);
  const mine = page.getByLabel('My expenses');
  await mine.getByText('Personal').first().waitFor({ timeout: 10_000 });
  if ((await page.getByRole('tab', { name: 'Mine' }).getAttribute('aria-selected')) !== 'true') {
    throw new Error('?tab=mine did not open the Mine tab');
  }
  await s.shot('01-mine');

  await page.getByRole('button', { name: 'Add expense' }).click();
  const personal = page.getByRole('radio', { name: 'Personal' });
  if ((await personal.getAttribute('aria-checked')) !== 'true') {
    throw new Error('the form did not start on Personal from Mine');
  }
  if (await page.getByRole('combobox', { name: 'Paid by' }).count()) {
    throw new Error('Paid by shows on a personal expense');
  }
  await page.getByLabel(/^Amount/).fill('9.90');
  await page.getByLabel(/Description/).fill(description);
  await s.shot('02-personal-form');
  await page.getByRole('button', { name: 'Save expense' }).click();

  const row = mine.getByText(description);
  await row.waitFor({ timeout: 10_000 });
  await row.scrollIntoViewIfNeeded();
  await s.shot('03-listed-on-mine');

  const { trip: stored } = await s.gql(
    `query($id: ID!) { trip(id: $id) {
      expenses { id description }
      myExpenses { id description amount personal }
    } }`,
    { id: trip.id },
  );
  const saved = stored.myExpenses.find((e) => e.description === description);
  if (!saved || saved.amount !== '9.90' || !saved.personal) {
    throw new Error(`not stored as a 9.90 personal expense: ${JSON.stringify(saved)}`);
  }
  if (stored.expenses.some((e) => e.description === description)) {
    throw new Error('the personal expense is in the group list');
  }
  s.note('stored', saved);

  await page.getByRole('tab', { name: 'Group' }).click();
  await page.getByLabel('Expense list').waitFor({ timeout: 10_000 });
  if (await page.getByLabel('Expense list').getByText(description).count()) {
    throw new Error('the personal expense shows on the Group tab');
  }
  await s.shot('04-not-on-group');

  await page.getByRole('tab', { name: 'Mine' }).click();
  await page.getByRole('button', { name: `Delete ${description}` }).click();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await row.waitFor({ state: 'detached', timeout: 10_000 });
  verdict = 'pass';
} catch (e) {
  await s.shot('error').catch(() => undefined);
  s.note('error', String(e));
} finally {
  // Leave the demo data as it was, even after a failed run.
  const { trips } = await s
    .gql('{ trips { id myExpenses { id description } } }')
    .catch(() => ({ trips: [] }));
  for (const e of trips
    .flatMap((t) => t.myExpenses)
    .filter((e) => e.description.startsWith('Verify souvenir '))) {
    await s.gql('mutation($id: ID!) { deleteExpense(id: $id) }', { id: e.id }).catch(() => undefined);
    s.note('cleaned up', e.description);
  }
  const { dir, problems } = await s.close(verdict);
  console.log(`${verdict.toUpperCase()} personal-expense (${viewport}). Evidence: ${dir}`);
  if (problems.length) console.log(problems.join('\n'));
  process.exitCode = verdict === 'pass' && !problems.length ? 0 : 1;
}
