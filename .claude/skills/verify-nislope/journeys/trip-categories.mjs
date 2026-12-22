#!/usr/bin/env node
// Categories: add one from the expense form and use it, see its icon in the list, filters and
// stats, rename it (its expense follows), delete it (its expense moves to Other), then clean up.
// Usage: node .claude/skills/verify-nislope/journeys/trip-categories.mjs [mobile|desktop]
import { openSession } from '../scripts/session.mjs';

const viewport = process.argv[2] ?? 'desktop';
const s = await openSession({ run: 'trip-categories', viewport });
const { page } = s;
// The viewport keeps a phone and a desktop run at the same time apart.
const stamp = `${String(Date.now()).slice(-6)}${viewport[0]}`;
const description = `Verify dive ${stamp}`;
const first = `Verify ${stamp}`;
const second = `Verify new ${stamp}`;
const QUERY = `query($id: ID!) { trip(id: $id) {
  categories { id name icon color } expenses { id description category } } }`;
let verdict = 'fail';
let tripId;
try {
  const { trips } = await s.gql('{ trips { id name } }');
  tripId = trips.find((t) => t.name.startsWith('Lisbon'))?.id ?? trips[0].id;
  const stored = async () => {
    const { trip } = await s.gql(QUERY, { id: tripId });
    return {
      own: trip.categories.filter((c) => c.name.endsWith(stamp)),
      expense: trip.expenses.find((e) => e.description === description),
    };
  };
  const check = (what, got, want) => {
    s.note(what, got);
    if (JSON.stringify(got) !== JSON.stringify(want))
      throw new Error(`${what}: ${JSON.stringify(got)}, expected ${JSON.stringify(want)}`);
  };

  await page.goto(`${s.base}/trips/${tripId}/expenses?add`);
  await page.getByLabel(/^Amount/).fill('45');
  await page.getByLabel(/Description/).fill(description);
  await page.getByRole('combobox', { name: 'Category' }).click();
  await s.shot('01-category-field');
  await page.getByRole('option', { name: 'New category…' }).click();
  const form = page.getByRole('dialog', { name: 'New category' });
  await form.getByLabel('Name').fill(first);
  await form.getByRole('radio', { name: 'Blue-green' }).check();
  await form.getByRole('radio', { name: 'Beach umbrella' }).check();
  await s.shot('02-new-category');
  await form.getByRole('button', { name: 'Add category' }).click();
  await form.waitFor({ state: 'detached' });
  await page.getByRole('combobox', { name: 'Category' }).getByText(first).waitFor();
  await s.shot('03-chosen');
  await page.getByRole('button', { name: 'Save expense' }).click();
  const list = page.getByLabel('Expense list');
  const row = list.getByText(description).filter({ visible: true });
  await row.waitFor({ timeout: 10_000 });
  await row.scrollIntoViewIfNeeded();
  await s.shot('04-listed');
  check('saved in', (await stored()).expense.category, first);
  await list.getByRole('button', { name: new RegExp(`^${first}`) }).click();

  await list.getByRole('button', { name: 'Categories' }).click();
  const all = page.getByRole('dialog', { name: 'Categories' });
  await all.getByText(first, { exact: true }).waitFor();
  await s.shot('05-categories');
  await all.getByRole('button', { name: `Edit ${first}` }).click();
  const edit = page.getByRole('dialog', { name: 'Edit category' });
  // A name another category has is refused, and nothing typed is lost.
  await edit.getByLabel('Name').fill('groceries');
  await edit.getByRole('button', { name: 'Save' }).click();
  await edit.getByRole('alert').waitFor();
  await s.shot('06-name-taken');
  await edit.getByLabel('Name').fill(second);
  await edit.getByRole('button', { name: 'Save' }).click();
  await all.getByText(second).waitFor();
  const renamed = await stored();
  check('renamed to', renamed.own.map((c) => [c.name, c.icon, c.color]), [[second, 'BEACH', 'CYAN']]);
  check('its expense followed', renamed.expense.category, second);

  await all.getByRole('button', { name: `Delete ${second}` }).click();
  await s.shot('07-confirm-delete');
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await all.getByText(second, { exact: true }).waitFor({ state: 'detached' });
  const after = await stored();
  check('left after deleting', after.own, []);
  check('its expense moved to', after.expense.category, 'Other');
  await all.getByRole('button', { name: 'Close' }).click();
  // The list was filtered by it, so the filter moved to Other too.
  await list.getByRole('button', { name: /^Other/, pressed: true }).waitFor();
  await s.shot('08-in-other');

  await page.goto(`${s.base}/trips/${tripId}/expenses?stats=open`);
  await page.getByRole('heading', { name: 'By category' }).scrollIntoViewIfNeeded();
  await s.shot('09-stats');
  verdict = 'pass';
} catch (e) {
  await s.shot('error').catch(() => undefined);
  s.note('error', String(e));
  console.log(String(e));
} finally {
  // Leave the demo data as it was, even after a failed run.
  const { trip } = await s.gql(QUERY, { id: tripId }).catch(() => ({ trip: null }));
  for (const e of trip?.expenses.filter((x) => x.description === description) ?? [])
    await s.gql('mutation($id: ID!) { deleteExpense(id: $id) }', { id: e.id }).catch(() => undefined);
  for (const c of trip?.categories.filter((x) => x.name.endsWith(stamp)) ?? [])
    await s.gql('mutation($id: ID!) { deleteTripCategory(id: $id) }', { id: c.id }).catch(() => undefined);
  const { dir, problems } = await s.close(verdict);
  console.log(`${verdict.toUpperCase()} trip-categories (${viewport}). Evidence: ${dir}`);
  if (problems.length) console.log(problems.join('\n'));
  process.exitCode = verdict === 'pass' && !problems.length ? 0 : 1;
}
