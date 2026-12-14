#!/usr/bin/env node
// Expenses: leave a shared expense out of the budget. The seeded flight shows "Not in budget"; an
// expense added with the "Leave out of budget" switch on raises Trip total but not the budget's
// spent, and wears the marker too. Deletes what it added.
// Usage: node .claude/skills/verify-nislope/journeys/out-of-budget.mjs [mobile|desktop]
import { openSession } from '../scripts/session.mjs';

const viewport = process.argv[2] ?? 'desktop';
const s = await openSession({ run: 'out-of-budget', viewport });
const { page } = s;
const description = `Verify out of budget ${Date.now()}`;
const SUMMARY = 'query($id: ID!) { trip(id: $id) { expenseSummary { total budget { spent } } } }';
let verdict = 'fail';
try {
  const { trips } = await s.gql('{ trips { id name } }');
  const trip = trips.find((t) => t.name === 'Lisbon with the crew') ?? trips[0];
  s.note('trip', trip);
  const before = (await s.gql(SUMMARY, { id: trip.id })).trip.expenseSummary;
  s.note('before', before);

  await page.goto(`${s.base}/trips/${trip.id}/expenses`);
  const list = page.getByLabel('Expense list');
  const rowOf = (text) => list.locator('li, tr').filter({ hasText: text }).filter({ visible: true });
  const flight = rowOf('Flights to Lisbon');
  await flight.getByText('Not in budget').waitFor({ timeout: 10_000 });
  await flight.scrollIntoViewIfNeeded();
  await s.shot('01-seeded-marker');

  await page.getByRole('button', { name: 'Add expense' }).click();
  await page.getByLabel(/^Amount/).fill('200');
  await page.getByLabel(/Description/).fill(description);
  const toggle = page.getByRole('switch', { name: 'Leave out of budget' });
  await toggle.click();
  if ((await toggle.getAttribute('aria-checked')) !== 'true') throw new Error('switch did not turn on');
  await toggle.scrollIntoViewIfNeeded();
  await s.shot('02-form-switch-on');
  await page.getByRole('button', { name: 'Save expense' }).click();

  const added = rowOf(description);
  await added.getByText('Not in budget').waitFor({ timeout: 10_000 });
  await added.scrollIntoViewIfNeeded();
  await s.shot('03-added-marker');

  const after = (await s.gql(SUMMARY, { id: trip.id })).trip.expenseSummary;
  s.note('after', after);
  if (Math.abs(Number(after.total) - Number(before.total) - 200) > 0.001) {
    throw new Error(`Trip total should rise by 200: ${before.total} → ${after.total}`);
  }
  if (after.budget?.spent !== before.budget?.spent) {
    throw new Error(`budget spent moved: ${before.budget?.spent} → ${after.budget?.spent}`);
  }
  verdict = 'pass';
} catch (e) {
  await s.shot('error').catch(() => undefined);
  s.note('error', String(e));
} finally {
  const { trips } = await s.gql('{ trips { id expenses { id description } } }').catch(() => ({ trips: [] }));
  for (const e of trips.flatMap((t) => t.expenses).filter((e) => e.description.startsWith('Verify out of budget '))) {
    await s.gql('mutation($id: ID!) { deleteExpense(id: $id) }', { id: e.id }).catch(() => undefined);
    s.note('cleaned up', e.description);
  }
  const { dir, problems } = await s.close(verdict);
  console.log(`${verdict.toUpperCase()} out-of-budget (${viewport}). Evidence: ${dir}`);
  if (problems.length) console.log(problems.join('\n'));
  process.exitCode = verdict === 'pass' && !problems.length ? 0 : 1;
}
