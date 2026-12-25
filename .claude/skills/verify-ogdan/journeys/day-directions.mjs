#!/usr/bin/env node
// Directions for the day: today's row starts from the phone, Day 4's goes from the stay and back,
// each travel row of its day plan opens its own leg, and a long day splits into parts on a phone.
// Reads the links' addresses; Google's own page isn't opened. Leaves the demo trip as it was.
// Both sizes add stops to Day 4, so run one at a time.
// Usage: node .claude/skills/verify-ogdan/journeys/day-directions.mjs [mobile|desktop]
import { openSession } from '../scripts/session.mjs';

const viewport = process.argv[2] ?? 'mobile';
const s = await openSession({ run: 'day-directions', viewport });
const { page } = s;
page.setDefaultTimeout(8000);
// Google Maps takes fewer stops in a phone's browser, which the page tells by its name.
if (viewport === 'mobile')
  await page.addInitScript(() =>
    Object.defineProperty(navigator, 'userAgent', { get: () => 'Mozilla/5.0 (Linux; Android 16) Mobile' }),
  );
const PREFIX = `QA stop (${viewport})`;
let verdict = 'fail';
let trip;

const dialog = page.locator('dialog').last();
const query = async (link) =>
  Object.fromEntries(new URL(await link.getAttribute('href')).searchParams);
const expect = (ok, what, got) => {
  s.note(what, got);
  if (!ok) throw new Error(`${what}: ${JSON.stringify(got)}`);
};

try {
  const { trips } = await s.gql('{ trips { id } }');
  trip = trips[0].id;
  const { trip: t } = await s.gql(`query($id: ID!) { trip(id: $id) { days { id date } } }`, {
    id: trip,
  });
  const [day3, day4] = [t.days[2], t.days[3]];
  const date = day4.date.slice(0, 10);

  await page.goto(`${s.base}/trips/${trip}/itinerary`);
  await page.getByText('Petiscos before the show').filter({ visible: true }).first().waitFor();
  const rest = page.getByRole('link', { name: /^Directions for the rest of today/ }).first();
  // late in the evening fewer than two stops are left, and today has no row
  if (await rest.count()) {
    const q = await query(rest);
    expect(!q.origin && q.destination === '38.7118,-9.1278', 'today, from here to the stay', q);
    await rest.scrollIntoViewIfNeeded();
    await s.shot('01-today');
  } else s.note('today', `nothing left to walk (${day3.date})`);

  // the plan itself, opened from the day check
  await page.goto(`${s.base}/trips/${trip}/itinerary?day=${date}`);
  if (viewport === 'mobile') {
    await page.getByRole('link', { name: /^Directions for the day/ }).first().waitFor();
    await s.shot('02-day-4');
  }
  await page.getByRole('button', { name: /^Day plan for Day 4/ }).filter({ visible: true }).click();
  const whole = await query(dialog.getByRole('link', { name: /^Directions for the day/ }).first());
  expect(
    whole.origin === '38.7118,-9.1278' && whole.destination === whole.origin,
    'Day 4, from the stay and back',
    whole,
  );
  const legs = dialog.getByRole('listitem').getByRole('link', { name: /Directions/ });
  expect((await legs.count()) === 3, 'travel rows with their own directions', await legs.count());
  const middle = await query(legs.nth(1));
  expect(
    middle.origin_place_id === 'demo_jeronimos' &&
      middle.destination_place_id === 'demo_torre_de_belem' &&
      middle.travelmode === 'walking',
    'Jerónimos to the tower, on foot',
    middle,
  );
  await s.shot('03-day-plan');

  for (const [i, location] of ['Alcântara', 'Estrela', 'Chiado'].entries())
    await s.gql(
      `mutation($input: ProposeActivityInput!) { proposeActivity(input: $input) { id } }`,
      { input: { tripId: trip, dayId: day4.id, title: `${PREFIX} ${i + 1}`, location, scheduleNow: true } },
    );
  await page.reload();
  await page.getByText(`${PREFIX} 3`).filter({ visible: true }).first().waitFor();
  await page.getByRole('button', { name: /^Day plan for Day 4/ }).filter({ visible: true }).click();
  await dialog.getByRole('link', { name: /^Directions for the day/ }).first().waitFor();
  const parts = await dialog.getByRole('link', { name: /^Directions for the day/ }).count();
  expect(viewport === 'mobile' ? parts > 1 : parts === 1, 'parts of a long day', parts);
  await s.shot('04-long-day');

  await page.goto(`${s.base}/trips/${trip}/itinerary?day=${date}&lang=he`);
  await page.getByRole('button', { name: /^תוכנית היום ל/ }).filter({ visible: true }).nth(viewport === 'mobile' ? 0 : 3).click();
  await dialog.getByRole('link', { name: /^הוראות הגעה לכל היום/ }).first().waitFor();
  await s.shot('05-hebrew');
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
    if (title.startsWith(PREFIX))
      await s.gql(`mutation($id: ID!) { removeActivity(activityId: $id) }`, { id });
}
const { dir, problems } = await s.close(verdict);
console.log(`${verdict === 'pass' && !problems.length ? 'PASS' : 'FAIL'} ${dir}`);
if (problems.length) console.log(problems.join('\n'));
process.exit(verdict === 'pass' && !problems.length ? 0 : 1);
