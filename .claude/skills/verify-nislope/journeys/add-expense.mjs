#!/usr/bin/env node
// Expenses: add an expense through the dialog, prove it is listed and stored, then delete it so
// the demo data stays as it was. Usage: node .claude/skills/verify-nislope/journeys/add-expense.mjs [mobile|desktop]
import { openSession } from '../scripts/session.mjs';

const viewport = process.argv[2] ?? 'desktop';
const s = await openSession({ run: 'add-expense', viewport });
const { page } = s;
const description = `Verify coffee ${Date.now()}`;
let verdict = 'fail';
try {
  const { trips } = await s.gql('{ trips { id name } }');
  const trip = trips[0];
  s.note('trip', trip);
  await page.goto(`${s.base}/trips/${trip.id}/expenses`);
  await page.getByRole('button', { name: 'Add expense' }).click();
  await page.getByLabel(/^Amount/).fill('12.50');
  await page.getByLabel(/Description/).fill(description);
  await s.shot('01-filled');
  await page.getByRole('button', { name: 'Save expense' }).click();

  // Phone rows and the desktop table both render; only one is visible per viewport.
  const row = page.getByLabel('Expense list').getByText(description).filter({ visible: true });
  await row.waitFor({ timeout: 10_000 });
  await row.scrollIntoViewIfNeeded();
  await s.shot('02-listed');

  const { trip: stored } = await s.gql(
    'query($id: ID!) { trip(id: $id) { expenses { id description amount } } }',
    { id: trip.id },
  );
  const saved = stored.expenses.find((e) => e.description === description);
  if (!saved || saved.amount !== '12.50') throw new Error(`not stored as 12.50: ${JSON.stringify(saved)}`);
  s.note('stored', saved);

  await page.getByRole('button', { name: `Delete ${description}` }).filter({ visible: true }).click();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await row.waitFor({ state: 'detached', timeout: 10_000 });
  await s.shot('03-deleted');
  verdict = 'pass';
} catch (e) {
  await s.shot('error').catch(() => undefined);
  s.note('error', String(e));
} finally {
  // Leave the demo data as it was, even after a failed run: remove every expense this journey made.
  const { trips } = await s.gql('{ trips { id expenses { id description } } }').catch(() => ({ trips: [] }));
  for (const e of trips.flatMap((t) => t.expenses).filter((e) => e.description.startsWith('Verify coffee '))) {
    await s.gql('mutation($id: ID!) { deleteExpense(id: $id) }', { id: e.id }).catch(() => undefined);
    s.note('cleaned up', e.description);
  }
  const { dir, problems } = await s.close(verdict);
  console.log(`${verdict.toUpperCase()} add-expense (${viewport}). Evidence: ${dir}`);
  if (problems.length) console.log(problems.join('\n'));
  process.exitCode = verdict === 'pass' && !problems.length ? 0 : 1;
}
