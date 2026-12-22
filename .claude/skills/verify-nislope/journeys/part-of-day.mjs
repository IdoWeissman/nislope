#!/usr/bin/env node
// A plan for a part of the day end to end: add one for the evening (the parts stay in view above
// the times), see it on its card between the timed plans, switch it to an exact time and back to
// the morning, read it in the day plan, then in Hebrew. Leaves the demo trip as it was.
// Usage: node .claude/skills/verify-nislope/journeys/part-of-day.mjs [mobile|desktop]
import { openSession } from '../scripts/session.mjs';

const viewport = process.argv[2] ?? 'mobile';
const s = await openSession({ run: 'part-of-day', viewport });
const { page } = s;
page.setDefaultTimeout(8000);
const TITLE = `QA river walk (${viewport})`;
let verdict = 'fail';
let trip;

const day4 = async () => {
  const { trip: t } = await s.gql(
    `query($id: ID!) { trip(id: $id) { days { id date position activities { id title startTime partOfDay } } } }`,
    { id: trip },
  );
  return t.days[3];
};
const stored = async () => (await day4()).activities.find((a) => a.title === TITLE);
const expectWhen = async (label, startTime, partOfDay) => {
  const got = await stored();
  s.note(label, got);
  if (got?.startTime !== startTime || got?.partOfDay !== partOfDay)
    throw new Error(`${label}: ${got?.startTime} / ${got?.partOfDay}`);
};
const order = async () => {
  const { id } = await day4();
  const { trip: t } = await s.gql(
    `query($id: ID!, $d: ID!) { trip(id: $id) { agenda(dayId: $d) { time title } } }`,
    { id: trip, d: id },
  );
  return t.agenda.map((a) => a.title);
};
const dialog = page.locator('dialog').last();
const option = (name) => page.getByRole('option', { name, exact: true });
const openTimes = () => dialog.getByLabel('Time', { exact: true }).click();
const card = () => page.getByRole('button', { name: TITLE, exact: true }).filter({ visible: true });
const save = async () => {
  await dialog.getByRole('button', { name: 'Save changes' }).click();
  await page.getByText('Changes saved.').first().waitFor();
};

try {
  const { trips } = await s.gql('{ trips { id } }');
  trip = trips[0].id;
  await page.goto(`${s.base}/trips/${trip}/itinerary`);
  await page.getByText('Petiscos before the show').filter({ visible: true }).first().waitFor();
  await s.shot('01-today');
  const date = (await day4()).date.slice(0, 10);
  await page.goto(`${s.base}/trips/${trip}/itinerary?day=${date}&add=${date}`);
  await dialog.getByLabel('What').first().fill(TITLE);
  await page.keyboard.press('Escape');
  if (await page.getByRole('alertdialog').count())
    await page.getByRole('button', { name: 'Keep editing' }).click();
  await openTimes();
  await page.waitForTimeout(400);
  // the list opens at a free time further down, with the parts still on screen
  for (const name of ['Any time', 'Morning', 'Afternoon', 'Evening'])
    if (!(await option(name).isVisible())) throw new Error(`${name} is out of view`);
  await s.shot('02-time-list');
  await option('Evening').click();
  await dialog.getByRole('button', { name: 'Add to itinerary' }).click();
  await card().waitFor();
  await expectWhen('added for the evening', null, 'EVENING');
  await card().scrollIntoViewIfNeeded();
  await s.shot('03-evening-card');

  await card().click();
  await dialog.getByText('Evening').waitFor();
  await dialog.getByRole('button', { name: 'Edit', exact: true }).click();
  await openTimes();
  await option('16:00').click();
  await save();
  await expectWhen('an exact time', '16:00', null);
  await dialog.getByRole('button', { name: 'Edit', exact: true }).click();
  // the keyboard reaches the parts above the times
  await dialog.getByLabel('Time', { exact: true }).focus();
  await page.keyboard.press('Enter');
  await option('16:00').waitFor();
  await page.waitForTimeout(200);
  await page.keyboard.press('Home');
  await page.waitForTimeout(100);
  await page.keyboard.press('ArrowDown');
  await page.waitForTimeout(100);
  await page.keyboard.press('Enter');
  await save();
  await expectWhen('the morning', null, 'MORNING');
  const titles = await order();
  s.note('order', titles);
  // the other viewport's run may have its own plan there
  if (titles.find((t) => t === TITLE || !t.startsWith('QA ')) !== TITLE) throw new Error('the morning plan is not first');
  await s.shot('04-morning-sheet');
  await dialog.getByRole('button', { name: 'Close' }).click();

  await page.getByRole('button', { name: /^Day plan for Day 4/ }).filter({ visible: true }).first().click();
  await dialog.getByText(/in the morning/).first().waitFor();
  await s.shot('05-day-plan');

  await page.goto(`${s.base}/trips/${trip}/itinerary?day=${date}&lang=he`);
  await page.getByText('בוקר', { exact: true }).filter({ visible: true }).first().waitFor();
  await s.shot('06-hebrew');
  await page.goto(`${s.base}/trips/${trip}?lang=he`);
  await page.getByText('Petiscos before the show').filter({ visible: true }).first().waitFor();
  await page.getByText('Petiscos before the show').filter({ visible: true }).last().scrollIntoViewIfNeeded();
  await s.shot('07-overview-hebrew');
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
