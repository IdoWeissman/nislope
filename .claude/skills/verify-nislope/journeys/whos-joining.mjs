#!/usr/bin/env node
// Who's joining end to end: say in on a plan, change to out, turn on My plans and see the plan leave
// the day, turn it off, take the answer back, and see what a failed save says. A look in Hebrew
// closes it. Leaves the demo account's answers as they were.
// Usage: node .claude/skills/verify-nislope/journeys/whos-joining.mjs [mobile|desktop]
import { openSession } from '../scripts/session.mjs';

const viewport = process.argv[2] ?? 'mobile';
const s = await openSession({ run: 'whos-joining', viewport });
const { page } = s;
page.setDefaultTimeout(8000);
// Each viewport answers on a plan of its own, so the two can run at the same time. Fado night is
// today, 20:00 to 22:30: run mobile before it ends in Lisbon, when its card stops asking.
const TITLE = viewport === 'mobile' ? 'Fado night' : 'Pastéis de Belém + Jerónimos';
let verdict = 'fail';
let trip;
let before;

const stored = async () => {
  const { trip: t } = await s.gql(
    `query($id: ID!) { trip(id: $id) { days { date activities {
       id title viewerJoining joining { name } notJoining { name } } } } }`,
    { id: trip },
  );
  for (const d of t.days)
    for (const a of d.activities) if (a.title === TITLE) return { date: d.date.slice(0, 10), ...a };
  throw new Error(`${TITLE} is not on the itinerary`);
};
const expectAnswer = async (label, want) => {
  // the page shows the answer before the server has it
  for (let i = 0; i < 20; i++) {
    const got = await stored();
    if (got.viewerJoining === want) return s.note(label, got);
    await page.waitForTimeout(150);
  }
  throw new Error(`${label}: stored ${(await stored()).viewerJoining}, expected ${want}`);
};
const setAnswer = (joining) =>
  s.gql('mutation($a: ID!, $j: Boolean) { setJoining(activityId: $a, joining: $j) { id } }', {
    a: before.id,
    j: joining,
  });
const dialog = page.locator('dialog').last();
const card = () => page.getByRole('button', { name: TITLE, exact: true }).filter({ visible: true });
const myPlans = page.getByRole('button', { name: 'My plans', exact: true });
// Today folds what is already over (phones).
const unfold = async () => {
  if (await card().count()) return;
  await page.getByText(/done earlier$/).filter({ visible: true }).first().click();
};
const close = () => dialog.getByRole('button', { name: 'Close' }).click();

try {
  const { trips } = await s.gql('{ trips { id } }');
  trip = trips[0].id;
  before = await stored();
  await setAnswer(null);
  await page.goto(`${s.base}/trips/${trip}/itinerary?day=${before.date}`);
  await page.getByRole('heading', { name: 'Itinerary', exact: true }).waitFor();
  await page.getByText('My plans', { exact: true }).first().waitFor();
  await unfold();
  await card().waitFor();
  await page
    .locator('article', { hasText: TITLE })
    .filter({ visible: true })
    .getByText('You in?')
    .waitFor();
  await s.shot('01-faces-on-cards');

  await card().click();
  await dialog.getByText('No answer yet').waitFor();
  await dialog.getByRole('button', { name: "I'm in" }).click();
  await dialog.locator('button[aria-pressed=true]', { hasText: "I'm in" }).waitFor();
  await expectAnswer('in', true);
  await s.shot('02-in');
  await dialog.getByRole('button', { name: "I'm out" }).click();
  await dialog.locator('button[aria-pressed=true]', { hasText: "I'm out" }).waitFor();
  await expectAnswer('out', false);
  await s.shot('03-out');
  await close();

  await myPlans.click();
  await page.getByText(/hidden: you're not joining$/).first().waitFor();
  if (await card().count()) throw new Error(`${TITLE} still shows in My plans`);
  if (!page.url().includes('mine=1')) throw new Error('My plans is not in the address');
  await page.getByText(/hidden: you're not joining$/).first().scrollIntoViewIfNeeded();
  await s.shot('04-my-plans');
  // Show brings it back, and focus goes to the filter it turned off.
  await page
    .getByRole('button', { name: /hidden: you're not joining/ })
    .first()
    .click();
  if (!(await myPlans.evaluate((el) => el === document.activeElement)))
    throw new Error('focus is not on My plans after Show');
  // the group's day is back once nothing says it is hidden
  await page.getByText(/hidden: you're not joining$/).first().waitFor({ state: 'detached' });
  await unfold();

  await card().click();
  // Pressing the chosen answer again keeps it; Clear takes it back.
  await dialog.getByRole('button', { name: "I'm out" }).click();
  await page.waitForTimeout(400);
  await expectAnswer('pressed again', false);
  const buttonTop = () =>
    dialog.getByRole('button', { name: "I'm in" }).evaluate((el) => el.getBoundingClientRect().top);
  const top = await buttonTop();
  await dialog.getByRole('button', { name: 'Clear my answer' }).click();
  await expectAnswer('taken back', null);
  if ((await buttonTop()) !== top) throw new Error('the answer buttons moved');

  // A save that fails puts the answer back and says so.
  await page.route('**/graphql', (route) =>
    route.request().postData()?.includes('SetJoining')
      ? route.fulfill({ json: { errors: [{ message: 'The server said no.' }] } })
      : route.fallback(),
  );
  await dialog.getByRole('button', { name: "I'm in" }).click();
  await dialog.getByRole('alert').waitFor();
  if (await dialog.locator('button[aria-pressed=true]').count())
    throw new Error('a failed answer still looks saved');
  await s.shot('05-failed');
  await page.unroute('**/graphql');

  await page.goto(`${s.base}/trips/${trip}/itinerary?activity=${before.id}&lang=he`);
  await dialog.getByText('מי מצטרפים').first().waitFor();
  await s.shot('06-hebrew');
  await page.goto(`${s.base}/trips/${trip}/itinerary?mine=1&lang=he`);
  await page.getByText(/לא אצטרף/).first().waitFor();
  await s.shot('07-my-plans-hebrew');

  // Out while My plans is on: the card leaves, focus lands on its day, and a toast says why.
  await page.goto(`${s.base}/trips/${trip}/itinerary?mine=1&day=${before.date}`);
  await card().click();
  await dialog.getByRole('button', { name: "I'm out" }).click();
  await expectAnswer('out in My plans', false);
  await close();
  await page.getByText(`${TITLE} is hidden from My plans.`).waitFor();
  await page.waitForTimeout(200);
  if ((await page.evaluate(() => document.activeElement?.tagName)) !== 'H2')
    throw new Error('focus is lost after the card left');
  await s.shot('08-left-my-plans');

  // A link to a plan on another day opens over that day, and closing it leaves focus there.
  const { trip: t } = await s.gql(
    'query($id: ID!) { trip(id: $id) { days { position activities { id } } } }',
    { id: trip },
  );
  const last = t.days.filter((d) => d.activities.length).at(-1);
  await page.goto(`${s.base}/trips/${trip}/itinerary?activity=${last.activities[0].id}`);
  await dialog.getByRole('button', { name: 'Close' }).waitFor();
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'detached' });
  await page.waitForTimeout(200);
  const focused = await page.evaluate(() => document.activeElement?.textContent ?? '');
  if (!focused.startsWith(`Day ${last.position + 1}`))
    throw new Error(`focus after closing a linked plan is on "${focused.slice(0, 40)}"`);
  verdict = 'pass';
} catch (e) {
  await s.shot('error').catch(() => undefined);
  s.note('error', String(e));
  console.error(e);
} finally {
  if (before) await setAnswer(before.viewerJoining);
}
const { dir, problems } = await s.close(verdict);
console.log(`${verdict === 'pass' && !problems.length ? 'PASS' : 'FAIL'} ${dir}`);
if (problems.length) console.log(problems.join('\n'));
process.exit(verdict === 'pass' && !problems.length ? 0 : 1);
