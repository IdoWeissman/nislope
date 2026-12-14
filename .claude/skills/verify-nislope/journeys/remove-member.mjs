#!/usr/bin/env node
// Members · Remove: settle Daniel's balance (a recorded payment, so his Remove button shows), open
// the Remove confirmation and prove it says his personal expenses on the trip will be deleted, then
// cancel and delete the payment so the demo data stays as it was. Nobody is actually removed.
// Usage: node .claude/skills/verify-nislope/journeys/remove-member.mjs [mobile|desktop]
import { openSession } from '../scripts/session.mjs';

const viewport = process.argv[2] ?? 'desktop';
const s = await openSession({ run: 'remove-member', viewport });
const { page } = s;
const PAYMENT = 'Verify payment';
let verdict = 'fail';
try {
  const { trips, me } = await s.gql(
    '{ me { id } trips { id name members { user { id name } } balances { user { id } amount } } }',
  );
  const trip = trips[0];
  const daniel = trip.members.find((m) => m.user.name === 'Daniel').user;
  const owes = -Number(trip.balances.find((b) => b.user.id === daniel.id)?.amount ?? 0);
  s.note('trip', { id: trip.id, danielOwes: owes });
  if (owes > 0) {
    await s.gql(
      'mutation($i: AddExpenseInput!) { addExpense(input: $i) { id } }',
      {
        i: {
          tripId: trip.id,
          description: PAYMENT,
          category: 'Settlement',
          amount: owes.toFixed(2),
          paidById: daniel.id,
          splitMethod: 'EXACT',
          splits: [{ userId: me.id, value: owes.toFixed(2) }],
        },
      },
    );
  }

  await page.goto(`${s.base}/trips/${trip.id}/members`);
  const remove = page.getByRole('button', { name: 'Remove', exact: true }).filter({ visible: true });
  await remove.first().waitFor({ timeout: 10_000 });
  await remove.first().click();
  const dialog = page.getByRole('dialog');
  await dialog.getByText('Remove Daniel?').waitFor({ timeout: 10_000 });
  const text = await dialog.innerText();
  if (!/their personal expenses on it will be deleted/.test(text)) {
    throw new Error(`the confirmation doesn't mention personal expenses: ${text}`);
  }
  await s.shot('01-remove-confirmation');
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await dialog.waitFor({ state: 'detached', timeout: 10_000 });
  verdict = 'pass';
} catch (e) {
  await s.shot('error').catch(() => undefined);
  s.note('error', String(e));
} finally {
  // Leave the demo data as it was, even after a failed run.
  const { trips } = await s
    .gql('{ trips { id expenses { id description } } }')
    .catch(() => ({ trips: [] }));
  for (const e of trips.flatMap((t) => t.expenses).filter((e) => e.description === PAYMENT)) {
    await s.gql('mutation($id: ID!) { deleteExpense(id: $id) }', { id: e.id }).catch(() => undefined);
    s.note('cleaned up', e.description);
  }
  const { dir, problems } = await s.close(verdict);
  console.log(`${verdict.toUpperCase()} remove-member (${viewport}). Evidence: ${dir}`);
  if (problems.length) console.log(problems.join('\n'));
  process.exitCode = verdict === 'pass' && !problems.length ? 0 : 1;
}
