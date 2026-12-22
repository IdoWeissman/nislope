#!/usr/bin/env node
// Categories: add one from the expense form and use it, see its icon in the list, filters and
// stats, rename it (its expense follows), delete it (its expense moves to the category chosen), then clean up. Along the way: the
// keyboard opens New category, and focus comes back to where it was.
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

  const focused = (what, name) =>
    page
      .waitForFunction((n) => {
        const el = document.activeElement;
        const label = el?.getAttribute('aria-label') ?? el?.labels?.[0]?.textContent ?? el?.textContent;
        return label?.trim().startsWith(n);
      }, name, { timeout: 5000 })
      .then(() => s.note(what, name))
      .catch(async () => {
        const got = await page.evaluate(() => document.activeElement?.outerHTML.slice(0, 200));
        throw new Error(`${what}: focus should be on ${name}, is on ${got}`);
      });

  await page.goto(`${s.base}/trips/${tripId}/expenses?add`);
  await focused('new expense starts on', 'Amount');
  await page.getByLabel(/^Amount/).fill('45');
  await page.getByLabel(/Description/).fill(description);
  await page.getByRole('combobox', { name: 'Category' }).click();
  await s.shot('01-category-field');
  // By keyboard: Enter opens it and must not press the button that gets the focus.
  await page.keyboard.press('End');
  await focused('End reaches', 'New category…');
  await page.keyboard.press('Enter');
  const form = page.getByRole('dialog', { name: 'New category' });
  await form.waitFor();
  // Back closes only this one: the expense under it keeps what was typed.
  await page.goBack();
  await form.waitFor({ state: 'detached' });
  check('kept after Back', await page.getByLabel(/Description/).inputValue(), description);
  await page.getByRole('combobox', { name: 'Category' }).click();
  await page.getByRole('option', { name: 'New category…' }).click();
  await form.waitFor();
  await page.waitForTimeout(300);
  await focused('new category starts on', 'Name');
  await form.getByLabel('Name').fill('Ferry');
  check('icon suggested', await form.getByRole('radio', { name: 'Sailing boat' }).isChecked(), true);
  await form.getByLabel('Name').fill(first);
  await form.getByRole('radio', { name: 'Blue-green' }).check();
  await form.getByRole('radio', { name: 'Car', exact: true }).check();
  await form.getByText('Looks the same as Transport.').waitFor();
  await form.getByRole('radio', { name: 'Beach umbrella' }).check();
  await s.shot('02-new-category');
  await form.getByRole('button', { name: 'Add category' }).click();
  await form.waitFor({ state: 'detached' });
  await focused('back on the category field', 'Category');
  await page.getByText(`${first} added.`).filter({ visible: true }).first().waitFor();
  await page.getByRole('combobox', { name: 'Category' }).getByText(first).waitFor();
  await s.shot('03-chosen');
  await page.getByRole('button', { name: 'Save expense' }).click();
  const list = page.getByLabel('Expense list');
  const row = list.getByText(description).filter({ visible: true });
  await row.waitFor({ timeout: 10_000 });
  await row.scrollIntoViewIfNeeded();
  await s.shot('04-listed');
  check('saved in', (await stored()).expense.category, first);

  await list.getByRole('button', { name: 'Categories' }).click();
  const all = page.getByRole('dialog', { name: 'Categories' });
  await all.getByText(first, { exact: true }).waitFor();
  await s.shot('05-categories');
  // Its count shows its expenses in the list.
  await all.getByRole('button', { name: `${first} 1 expense` }).click();
  await all.waitFor({ state: 'detached' });
  await list.getByRole('button', { name: new RegExp(`^${first}`), pressed: true }).waitFor();
  await page.waitForFunction(() => document.activeElement?.id === 'expense-list');
  await row.waitFor();
  await list.getByRole('button', { name: 'Categories' }).click();
  await all.getByRole('button', { name: `Edit category ${first}` }).click();
  const edit = page.getByRole('dialog', { name: 'Edit category' });
  // A name another category has is refused, and nothing typed is lost.
  await edit.getByLabel('Name').fill('groceries');
  await edit.getByText('This trip already has “Groceries”.').waitFor();
  check('can save a taken name', await edit.getByRole('button', { name: 'Save' }).isEnabled(), false);
  await s.shot('06-name-taken');
  await edit.getByLabel('Name').fill(second);
  await edit.getByRole('button', { name: 'Save' }).click();
  await all.getByText(second).waitFor();
  await edit.waitFor({ state: 'detached' });
  await focused('back on the pencil', `Edit category ${second}`);
  // The toast shows in the dialog, not dimmed behind it.
  await all.getByText('Category updated.').waitFor();
  await s.shot('07-renamed');
  const renamed = await stored();
  check('renamed to', renamed.own.map((c) => [c.name, c.icon, c.color]), [[second, 'BEACH', 'CYAN']]);
  check('its expense followed', renamed.expense.category, second);

  await all.getByRole('button', { name: `Delete category ${second}` }).click();
  await page.getByText('1 expense moves to Other, for everyone').waitFor();
  await page.getByRole('combobox', { name: 'Move its expenses to' }).click();
  await page.getByRole('option', { name: 'Transport' }).click();
  await page.getByText('1 expense moves to Transport, for everyone').waitFor();
  await s.shot('08-confirm-delete');
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await all.getByText(second, { exact: true }).waitFor({ state: 'detached' });
  const after = await stored();
  check('left after deleting', after.own, []);
  check('its expense moved to', after.expense.category, 'Transport');
  await all.getByText(`${second} deleted. 1 expense moved to Transport.`).waitFor();
  await focused('after deleting', 'New category');
  await all.getByRole('button', { name: 'Close' }).click();
  await focused('closing it goes back to', 'Categories');
  // The list was filtered by it: it shows everything again.
  await list.getByRole('button', { name: /^All/, pressed: true }).waitFor();
  await s.shot('09-all');

  await page.goto(`${s.base}/trips/${tripId}/expenses?stats=open`);
  await page.getByRole('heading', { name: 'By category' }).scrollIntoViewIfNeeded();
  await s.shot('10-stats');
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
