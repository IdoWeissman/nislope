#!/usr/bin/env node
// A plan for a part of the day end to end: add one for the evening (the parts stay in view above
// the times), see it on its card between the timed plans, switch it to an exact time and back to
// the morning, read it in the day plan, then in Hebrew; then add one whose time has passed. Leaves the demo trip as it was.
// Usage: node .claude/skills/verify-ogdan/journeys/part-of-day.mjs [mobile|desktop]
import { openSession } from '../scripts/session.mjs';

const viewport = process.argv[2] ?? 'mobile';
const s = await openSession({ run: 'part-of-day', viewport });
const { page } = s;
page.setDefaultTimeout(8000);
const TITLE = `QA river walk (${viewport})`;
const LATE = `QA night ferry (${viewport})`;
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
  // opened again it stands at the evening, with the choice highlighted and the times one arrow away
  await openTimes();
  await page.waitForTimeout(400);
  const focused = () => page.evaluate(() => document.activeElement?.textContent ?? '');
  if (!(await focused()).startsWith('Evening')) throw new Error(`highlighted: ${await focused()}`);
  if (!(await option('18:00').isVisible())) throw new Error('18:00 is out of view');
  await s.shot('02b-time-list-evening');
  await page.keyboard.press('ArrowDown');
  await page.waitForTimeout(100);
  if ((await focused()) !== '18:00') throw new Error(`after the parts: ${await focused()}`);
  await page.keyboard.press('Escape');
  // on a phone held sideways the parts must not cover the times
  const size = page.viewportSize();
  await page.setViewportSize({ width: 844, height: 390 });
  await openTimes();
  await page.waitForTimeout(400);
  await option('18:00').scrollIntoViewIfNeeded();
  const onTop = await option('18:00').evaluate((el) => {
    const { left, top, height } = el.getBoundingClientRect();
    return el.contains(document.elementFromPoint(left + 20, top + height / 2));
  });
  if (!onTop) throw new Error('on a short screen the times are covered');
  await s.shot('02c-time-list-sideways');
  await page.keyboard.press('Escape');
  await page.setViewportSize(size);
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
  // the part of the day, never the slot the planner tried it in
  await dialog.getByText(/^Morning/).first().waitFor();
  await s.shot('05-day-plan');

  await page.goto(`${s.base}/trips/${trip}/itinerary?day=${date}&lang=he`);
  await page.getByText('בוקר', { exact: true }).filter({ visible: true }).first().waitFor();
  await s.shot('06-hebrew');
  await page.goto(`${s.base}/trips/${trip}?lang=he`);
  await page.getByText('Petiscos before the show').filter({ visible: true }).first().waitFor();
  await page.getByText('Petiscos before the show').filter({ visible: true }).last().scrollIntoViewIfNeeded();
  await s.shot('07-overview-hebrew');

  // a plan for a time that has passed goes under "done earlier": the toast says so and shows it
  const { trip: t } = await s.gql(`query($id: ID!) { trip(id: $id) { days { id date } } }`, { id: trip });
  const today = t.days[2].date.slice(0, 10);
  await page.goto(`${s.base}/trips/${trip}/itinerary?day=${today}&add=${today}&lang=en`);
  await dialog.getByLabel('What').first().fill(LATE);
  await openTimes();
  await option('00:00').click();
  await dialog.getByRole('button', { name: 'Add to itinerary' }).click();
  await page.getByText(/with the plans done earlier/).first().waitFor();
  await s.shot('08-added-over');
  await page.getByRole('button', { name: 'Show', exact: true }).click();
  await dialog.getByText(LATE).first().waitFor();
  verdict = 'pass';
} catch (e) {
  await s.shot('error').catch(() => undefined);
  s.note('error', String(e));
  console.error(e);
} finally {
  const { trip: t } = await s
    .gql(`query($id: ID!) { trip(id: $id) { days { activities { id title } } } }`, { id: trip })
    .catch(() => ({ trip: null }));
  for (const { id, title } of t?.days.flatMap((d) => d.activities) ?? [])
    if (title === TITLE || title === LATE)
      await s.gql(`mutation($id: ID!) { removeActivity(activityId: $id) }`, { id });
}
const { dir, problems } = await s.close(verdict);
console.log(`${verdict === 'pass' && !problems.length ? 'PASS' : 'FAIL'} ${dir}`);
if (problems.length) console.log(problems.join('\n'));
process.exit(verdict === 'pass' && !problems.length ? 0 : 1);
