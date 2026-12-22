#!/usr/bin/env node
// Itinerary activities end to end: add one (inline checks first), open it, edit its notes, link
// and length, move it and undo, remove it and undo, then remove it for good. On desktop it also
// moves the card with the keyboard. Leaves the demo trip as it was.
// Usage: node .claude/skills/verify-nislope/journeys/edit-activity.mjs [mobile|desktop]
import { openSession } from '../scripts/session.mjs';

const viewport = process.argv[2] ?? 'mobile';
const s = await openSession({ run: 'edit-activity', viewport });
const { page } = s;
page.setDefaultTimeout(8000);
const TITLE = `QA museum visit (${viewport})`;
let verdict = 'fail';
let trip;

const stored = async () => {
  const { trip: t } = await s.gql(
    `query($id: ID!) { trip(id: $id) { days { position activities {
       id title description link durationMinutes startTime costPerPerson } } } }`,
    { id: trip },
  );
  for (const d of t.days)
    for (const a of d.activities) if (a.title.startsWith(TITLE)) return { day: d.position + 1, ...a };
  return null;
};
const expect = (label, got, want) => {
  s.note(label, got);
  for (const [k, v] of Object.entries(want))
    if (got?.[k] !== v) throw new Error(`${label}: ${k} is ${got?.[k]}, expected ${v}`);
};
const dialog = page.locator('dialog').last();
const choose = async (label, option) => {
  await dialog.getByLabel(label, { exact: true }).click();
  await page.getByRole('option', { name: option }).click();
};
const card = () => page.getByRole('button', { name: TITLE, exact: true }).filter({ visible: true });
const undo = () => page.getByRole('button', { name: 'Undo', exact: true }).click();

try {
  const { trips } = await s.gql('{ trips { id } }');
  trip = trips[0].id;
  await page.goto(`${s.base}/trips/${trip}/itinerary`);
  await page.getByText('Now', { exact: true }).or(page.getByText('Next', { exact: true })).first().waitFor();
  await s.shot('01-itinerary');

  await page.getByRole('button', { name: 'Add activity' }).filter({ visible: true }).first().click();
  await dialog.getByLabel(/^Cost pp/).fill('about 20');
  await dialog.getByText('Enter the cost as a number').waitFor();
  await dialog.getByRole('button', { name: 'Add to itinerary' }).click();
  await dialog.getByText('Say what the activity is.').waitFor();
  await s.shot('02-add-checks');
  await dialog.getByLabel('What').first().fill(TITLE);
  await page.keyboard.press('Escape'); // closes the suggestions, when there are any
  if (await page.getByRole('alertdialog').count())
    await page.getByRole('button', { name: 'Keep editing' }).click();
  await dialog.getByLabel(/^Cost pp/).fill('0');
  await choose('Day', /^Day 5/);
  await dialog.getByLabel('Time', { exact: true }).click();
  await s.shot('03-add-time');
  await page.getByRole('option', { name: '10:30' }).click();
  await dialog.getByRole('button', { name: 'Add to itinerary' }).click();
  await page.getByText(/^Added to Day 5/).waitFor();
  expect('added', await stored(), { day: 5, startTime: '10:30', costPerPerson: '0.00' });

  if (viewport === 'mobile') await page.getByRole('tab', { name: /^Day 5/ }).click();
  await card().click();
  await dialog.getByText('Free', { exact: true }).waitFor();
  await dialog.getByRole('button', { name: 'Edit', exact: true }).click();
  await choose('Takes', '1 h 30 min');
  await dialog.getByRole('button', { name: 'Add notes or a link' }).click();
  await dialog.getByLabel('Notes').fill('Bring the student cards.\nThe entrance is on the river side.');
  await dialog.getByLabel('Link').fill('museum.example.com/tickets');
  await page.keyboard.press('Escape');
  await page.getByRole('alertdialog', { name: 'Discard what you typed?' }).waitFor();
  await s.shot('04-edit-discard-asked');
  await page.getByRole('button', { name: 'Keep editing' }).click();
  await dialog.getByRole('button', { name: 'Save changes' }).click();
  await page.getByText('Changes saved.').waitFor();
  await dialog.getByText('Bring the student cards.').waitFor();
  await s.shot('05-opened-with-notes');
  expect('edited', await stored(), {
    day: 5,
    durationMinutes: 90,
    link: 'https://museum.example.com/tickets',
  });

  await choose('Move to another day', /^Day 4/);
  await page.getByText(`${TITLE} moved to Day 4`).waitFor();
  await s.shot('06-moved-undo');
  expect('moved', await stored(), { day: 4 });
  await undo();
  await card().waitFor();
  await page.getByText(`${TITLE} moved to Day 5`).waitFor();
  expect('move undone', await stored(), { day: 5 });

  if (viewport === 'desktop') {
    await page.getByRole('button', { name: `Drag to move ${TITLE}` }).focus();
    await page.keyboard.press('Space');
    await page.waitForTimeout(300);
    await page.keyboard.press('ArrowLeft');
    await page.waitForTimeout(400);
    await s.shot('07-keyboard-drag');
    await page.keyboard.press('Space');
    await page.getByText(`${TITLE} moved to Day 4`).waitFor();
    expect('keyboard moved', await stored(), { day: 4 });
    await undo();
    await page.getByText(`${TITLE} moved to Day 5`).waitFor();
  }

  await card().click();
  await dialog.getByRole('button', { name: 'Remove', exact: true }).click();
  await page.getByText(`${TITLE} removed.`).waitFor();
  await s.shot('08-removed-undo');
  if (await stored()) throw new Error('still on the itinerary after Remove');
  await undo();
  await page.getByText(`${TITLE} is back.`).waitFor();
  expect('restored', await stored(), { day: 5, durationMinutes: 90 });
  await s.shot('09-back');
  verdict = 'pass';
} catch (e) {
  await s.shot('error').catch(() => undefined);
  s.note('error', String(e));
  console.error(e);
} finally {
  const left = trip && (await stored().catch(() => null));
  if (left) await s.gql(`mutation($id: ID!) { removeActivity(activityId: $id) }`, { id: left.id });
}
const { dir, problems } = await s.close(verdict);
console.log(`${verdict === 'pass' && !problems.length ? 'PASS' : 'FAIL'} ${dir}`);
if (problems.length) console.log(problems.join('\n'));
process.exit(verdict === 'pass' && !problems.length ? 0 : 1);
