#!/usr/bin/env node
// Expenses · Mine · personal budget: Mine's totals (Personal, My share of group, My trip) and the
// My budget card, change the budget in its dialog, then the Overview's "Your budget" line, and
// prove a personal expense today takes its amount off "left today". Restores the seeded budget.
// Usage: node .claude/skills/verify-nislope/journeys/personal-budget.mjs [mobile|desktop]
import { openSession } from '../scripts/session.mjs';

const viewport = process.argv[2] ?? 'desktop';
const s = await openSession({ run: 'personal-budget', viewport });
const { page } = s;
const description = `Verify budget coffee ${Date.now()}`;
const MINE = `query($id: ID!) { trip(id: $id) {
  mySpending { personal groupShare total budget { total spent remaining perDay leftToday } }
} }`;
let verdict = 'fail';
let tripId = null;
let original = null;
try {
  const { trips } = await s.gql('{ trips { id name } }');
  tripId = trips[0].id;
  s.note('trip', trips[0]);
  const before = (await s.gql(MINE, { id: tripId })).trip.mySpending;
  original = before.budget?.total ?? null;
  s.note('mySpending', before);
  if (!before.budget) throw new Error('the demo account has no personal budget seeded');

  await page.goto(`${s.base}/trips/${tripId}/expenses?tab=mine`);
  const card = page.getByRole('region', { name: 'My budget' });
  await card.waitFor({ timeout: 10_000 });
  for (const label of ['Personal', 'My share of group', 'My trip']) {
    await page.getByText(label, { exact: true }).first().waitFor({ timeout: 5_000 });
  }
  const money = (d) => `€${Number(d).toLocaleString('en-US', { minimumFractionDigits: 2 })}`;
  await page.getByText(money(before.total)).first().waitFor({ timeout: 5_000 });
  await card.getByText('Left today').waitFor({ timeout: 5_000 });
  await s.shot('01-mine-totals-budget');
  await card.scrollIntoViewIfNeeded();
  await s.shot('02-my-budget-card');

  await page.getByRole('button', { name: 'Change my budget' }).click();
  const dialog = page.getByRole('dialog', { name: 'Change my budget' });
  await dialog.waitFor({ timeout: 5_000 });
  await dialog.getByLabel(/^Budget/).fill('900');
  await s.shot('03-my-budget-dialog');
  await dialog.getByRole('button', { name: 'Save budget' }).click();
  await page.getByText('Your budget is updated.').waitFor({ timeout: 10_000 });
  await card.getByText(/spent of €900\.00/).waitFor({ timeout: 10_000 });
  const changed = (await s.gql(MINE, { id: tripId })).trip.mySpending.budget;
  if (changed.total !== '900.00') throw new Error(`budget not saved: ${JSON.stringify(changed)}`);

  await page.goto(`${s.base}/trips/${tripId}/overview`);
  const line = page.getByText('Your budget', { exact: true });
  await line.waitFor({ timeout: 10_000 });
  const leftToday = (d) => `${Number(d) < 0 ? '−' : ''}${money(Math.abs(Number(d)))} left today`;
  await page.getByText(leftToday(changed.leftToday)).waitFor({ timeout: 5_000 });
  await line.scrollIntoViewIfNeeded();
  await s.shot('04-overview-your-budget');

  // A personal expense today comes off today's share, not the other days'.
  await s.gql(
    `mutation($i: AddExpenseInput!) { addExpense(input: $i) { id } }`,
    { i: { tripId, description, amount: '5.00', personal: true, spentAt: new Date().toISOString() } },
  );
  const after = (await s.gql(MINE, { id: tripId })).trip.mySpending.budget;
  s.note('after a €5 coffee today', after);
  if ((Number(changed.leftToday) - Number(after.leftToday)).toFixed(2) !== '5.00') {
    throw new Error(`left today moved from ${changed.leftToday} to ${after.leftToday}`);
  }
  await page.reload();
  await page.getByText(leftToday(after.leftToday)).waitFor({ timeout: 10_000 });
  verdict = 'pass';
} catch (e) {
  await s.shot('error').catch(() => undefined);
  s.note('error', String(e));
} finally {
  // Leave the demo data as it was, even after a failed run.
  if (tripId) {
    const { trip } = await s
      .gql('query($id: ID!) { trip(id: $id) { myExpenses { id description } } }', { id: tripId })
      .catch(() => ({ trip: { myExpenses: [] } }));
    for (const e of trip.myExpenses.filter((e) => e.description.startsWith('Verify budget '))) {
      await s.gql('mutation($id: ID!) { deleteExpense(id: $id) }', { id: e.id }).catch(() => {});
      s.note('cleaned up', e.description);
    }
    await s
      .gql('mutation($t: ID!, $b: String) { setMyBudget(tripId: $t, budget: $b) { id } }', {
        t: tripId,
        b: original,
      })
      .catch(() => undefined);
  }
  const { dir, problems } = await s.close(verdict);
  console.log(`${verdict.toUpperCase()} personal-budget (${viewport}). Evidence: ${dir}`);
  if (problems.length) console.log(problems.join('\n'));
  process.exitCode = verdict === 'pass' && !problems.length ? 0 : 1;
}
