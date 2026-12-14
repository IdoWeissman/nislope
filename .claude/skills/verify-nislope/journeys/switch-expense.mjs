#!/usr/bin/env node
// Expenses: switch an expense between Shared and Personal while editing it. Its payer makes a
// shared expense personal (saving asks for confirmation first) and it leaves the group's list;
// then shares it again (Paid by and the split come back). On someone else's expense the control
// is disabled. Deletes what it added.
// Usage: node .claude/skills/verify-nislope/journeys/switch-expense.mjs [mobile|desktop]
import { openSession } from '../scripts/session.mjs';

const viewport = process.argv[2] ?? 'desktop';
const s = await openSession({ run: 'switch-expense', viewport });
const { page } = s;
const description = `Verify switch ${Date.now()}`;
const STORED = `query($id: ID!) { trip(id: $id) {
  expenses { id description personal }
  myExpenses { id description personal }
} }`;
let verdict = 'fail';
try {
  const { trips, me } = await s.gql('{ me { id } trips { id name members { user { id name } } } }');
  const trip = trips.find((t) => t.name === 'Lisbon with the crew') ?? trips[0];
  s.note('trip', { id: trip.id, name: trip.name });
  const { addExpense } = await s.gql(
    'mutation($i: AddExpenseInput!) { addExpense(input: $i) { id } }',
    {
      i: {
        tripId: trip.id,
        description,
        category: 'Food',
        amount: '48.00',
        paidById: me.id,
        splitMethod: 'EQUAL',
        splits: trip.members.map((m) => ({ userId: m.user.id })),
      },
    },
  );
  const id = addExpense.id;

  // Shared → Personal: the payer's control is live, and saving asks first.
  await page.goto(`${s.base}/trips/${trip.id}/expenses?edit=${id}`);
  await page.getByRole('heading', { name: 'Edit expense' }).waitFor({ timeout: 10_000 });
  await page.getByRole('radio', { name: 'Personal' }).click();
  if (await page.getByRole('combobox', { name: 'Paid by' }).count()) {
    throw new Error('Paid by still shows on Personal');
  }
  await page.getByRole('button', { name: 'Save changes' }).click();
  await page.getByRole('heading', { name: 'Make this expense personal?' }).waitFor({ timeout: 10_000 });
  await s.shot('01-confirm-make-personal');
  await page.getByRole('button', { name: 'Make personal' }).click();
  await page.getByRole('heading', { name: 'Edit expense' }).waitFor({ state: 'detached', timeout: 10_000 });

  let stored = (await s.gql(STORED, { id: trip.id })).trip;
  if (stored.expenses.some((e) => e.id === id)) throw new Error('still in the group list');
  if (!stored.myExpenses.find((e) => e.id === id)?.personal) throw new Error('not personal on Mine');
  await page.goto(`${s.base}/trips/${trip.id}/expenses?tab=mine`);
  const row = page.getByLabel('My expenses').getByText(description);
  await row.waitFor({ timeout: 10_000 });
  await row.scrollIntoViewIfNeeded();
  await s.shot('02-personal-on-mine');

  // Personal → Shared: Paid by and the split come back, no confirmation.
  await page.goto(`${s.base}/trips/${trip.id}/expenses?tab=mine&edit=${id}`);
  await page.getByRole('heading', { name: 'Edit expense' }).waitFor({ timeout: 10_000 });
  await page.getByRole('radio', { name: 'Shared' }).click();
  await page.getByRole('combobox', { name: 'Paid by' }).waitFor({ timeout: 5_000 });
  await page.getByText('Split equally, everyone').waitFor({ timeout: 5_000 });
  await s.shot('03-share-again');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await page.getByRole('heading', { name: 'Edit expense' }).waitFor({ state: 'detached', timeout: 10_000 });
  stored = (await s.gql(STORED, { id: trip.id })).trip;
  if (!stored.expenses.some((e) => e.id === id)) throw new Error('not back in the group list');

  // Someone else's expense: the owner may edit it but not switch it.
  const { trip: group } = await s.gql(
    'query($id: ID!) { trip(id: $id) { expenses { id isSettlement paidBy { id name } } } }',
    { id: trip.id },
  );
  const theirs = group.expenses.find((e) => !e.isSettlement && e.paidBy.id !== me.id);
  if (theirs) {
    await page.goto(`${s.base}/trips/${trip.id}/expenses?edit=${theirs.id}`);
    await page.getByRole('heading', { name: 'Edit expense' }).waitFor({ timeout: 10_000 });
    if (!(await page.getByRole('radio', { name: 'Personal' }).isDisabled())) {
      throw new Error("Personal isn't disabled on someone else's expense");
    }
    await page.getByText(`Only ${theirs.paidBy.name}, who paid, can make this personal.`).waitFor();
    await s.shot('04-locked-for-owner');
  }
  verdict = 'pass';
} catch (e) {
  await s.shot('error').catch(() => undefined);
  s.note('error', String(e));
} finally {
  const { trips } = await s
    .gql('{ trips { id expenses { id description } myExpenses { id description } } }')
    .catch(() => ({ trips: [] }));
  const leftover = trips
    .flatMap((t) => [...t.expenses, ...t.myExpenses])
    .filter((e) => e.description.startsWith('Verify switch '));
  for (const e of new Map(leftover.map((e) => [e.id, e])).values()) {
    await s.gql('mutation($id: ID!) { deleteExpense(id: $id) }', { id: e.id }).catch(() => undefined);
    s.note('cleaned up', e.description);
  }
  const { dir, problems } = await s.close(verdict);
  console.log(`${verdict.toUpperCase()} switch-expense (${viewport}). Evidence: ${dir}`);
  if (problems.length) console.log(problems.join('\n'));
  process.exitCode = verdict === 'pass' && !problems.length ? 0 : 1;
}
