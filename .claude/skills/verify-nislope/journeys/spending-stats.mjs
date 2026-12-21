#!/usr/bin/env node
// Expenses: Spending stats on the Group tab. Starts collapsed giving the pace beside the budget per day (the
// demo trip is on); opening it
// shows one bar per category matching the API's `expenseSummary.stats` (Transport first in the
// seed: the €640 flight left out of the budget still counts), is remembered after a reload,
// `?stats=open` opens it, and tapping a bar filters the list and says so, with "Show them". Then the Mine tab: its stats match
// `mySpending.stats` (the viewer's share, totalling "My trip"), and a bar filters the Mine list.
// The day chart (both tabs): a bar per trip day plus the seed's Before the trip bar, today marked
// (its readout's second line giving today's share of what's left and that tab's Left today, the
// tick on today's bar), no whole-trip line, a key of at most three entries, no verdicts, By day
// first in the open card, Back to today keeping focus on today's bar, and `?stats=day` scrolled
// to it, its readout on today and on a tapped day. Average per day on both tabs matches the API and
// sits beside that tab's budget per day, says what it counts and what budget spending it leaves out
// (the API's `notInAverage`). The left-out line matches the API's `leftOut`.
// Leaves the section collapsed.
// Usage: node .claude/skills/verify-nislope/journeys/spending-stats.mjs [mobile|desktop]
import { openSession } from '../scripts/session.mjs';

const viewport = process.argv[2] ?? 'desktop';
const s = await openSession({ run: 'spending-stats', viewport });
const { page } = s;
const FIELDS = `total byCategory { category amount percent } leftOut today budgetPerDay averagePerDay
  notInAverage { beforeTrip laterDays afterTrip }
  byDay { day counted leftOut } before { counted leftOut } after { counted leftOut }`;
const STATS = `query($id: ID!) { trip(id: $id) { expenseSummary { total budget { leftToday perDay } stats { ${FIELDS} } } } }`;
const MINE = `query($id: ID!) { trip(id: $id) { mySpending { total budget { leftToday perDay } stats { ${FIELDS} } } } }`;

/** The day chart on screen agrees with the API's stats: bars, Before/After, today, the line. */
async function checkDays(section, stats, label) {
  const bars = section.getByRole('radiogroup', { name: 'Spending by day' }).getByRole('radio');
  const want = stats.byDay.length + (stats.before ? 1 : 0) + (stats.after ? 1 : 0);
  const got = await bars.count();
  if (got !== want) throw new Error(`${label}: ${got} day bars, expected ${want}`);
  const texts = await bars.allTextContents();
  if (stats.before && !texts[0].includes('Before the trip: '))
    throw new Error(`${label}: no Before the trip bar (${texts[0]})`);
  // No day passes a verdict on the budget: Left today on the Budget card is the only one.
  const judged = texts.find((t) => /(over|under|on) the line/.test(t));
  if (judged) throw new Error(`${label}: a day judges the budget: "${judged}"`);
  const today = section.locator('[role="radio"][aria-current="date"]');
  if ((await today.count()) !== 1) throw new Error(`${label}: today not marked once`);
  const key = section.getByRole('list', { name: 'Key' });
  // No whole-trip line on the chart: the key holds at most three entries, none of them a budget.
  const keys = await key.getByRole('listitem').allInnerTexts();
  if (keys.length > 3 || keys.some((k) => /per day|share/.test(k)))
    throw new Error(`${label}: key reads ${JSON.stringify(keys)}`);
  // While the trip is on, By day comes before Average per day in the open card.
  const order = await section.getByRole('heading', { level: 3 }).allInnerTexts();
  if (order.map((t) => t.toLowerCase()).indexOf('by day') !== 0)
    throw new Error(`${label}: By day isn't first: ${JSON.stringify(order)}`);
  // The readout starts on today; the bars are one Tab stop and the arrow keys move the choice.
  const readout = section.getByTestId('day-readout');
  const first = await readout.innerText();
  if (!first.startsWith('Today, ')) throw new Error(`${label}: readout starts on "${first}"`);
  // Its second line gives today's share of what's left and the Budget card's Left today, so the
  // chart can't argue with the card.
  const detail = section.getByTestId('day-readout-detail');
  const verdict = leftToday(stats);
  const wantDetail = [stats.perDay == null ? null : `Today’s\u00a0share\u00a0${euro(stats.perDay)}`, verdict]
    .filter(Boolean)
    .join(' · ');
  if ((await detail.textContent()) !== wantDetail)
    throw new Error(`${label}: today's second line reads "${await detail.textContent()}", want "${wantDetail}"`);
  if ((await section.getByTestId('today-share').count()) !== (stats.perDay == null ? 0 : 1))
    throw new Error(`${label}: today's tick doesn't match the budget`);
  const tabbable = await bars.evaluateAll((els) => els.filter((e) => e.tabIndex === 0).length);
  if (tabbable !== 1) throw new Error(`${label}: ${tabbable} day bars in the Tab order`);
  await today.focus();
  await today.press('ArrowLeft');
  const after = await readout.innerText();
  if (after === first) throw new Error(`${label}: ArrowLeft did not move the readout`);
  const firstDay = bars.nth(stats.before ? 1 : 0);
  await firstDay.click();
  if ((await firstDay.getAttribute('aria-checked')) !== 'true')
    throw new Error(`${label}: tapped day not checked`);
  const picked = await readout.innerText();
  if (!texts[stats.before ? 1 : 0].includes(picked))
    throw new Error(`${label}: readout after a tap reads "${picked}"`);
  // Choosing a day doesn't move the bars; Back to today returns the readout and focus to today.
  const box = section.getByTestId('day-chart');
  const top = async () => (await box.boundingBox()).y;
  const y0 = await top();
  const back = section.getByRole('button', { name: 'Back to today' });
  await back.click();
  if ((await top()) !== y0) throw new Error(`${label}: the bars moved when the day changed`);
  if ((await readout.innerText()) !== first) throw new Error(`${label}: Back to today didn't return`);
  if (await back.count()) throw new Error(`${label}: Back to today still shows on today`);
  if (!(await today.evaluate((el) => el === document.activeElement)))
    throw new Error(`${label}: focus isn't on today's bar after Back to today`);
  // A six-day trip with a Before bar fits a phone without scrolling sideways.
  if (await section.getByRole('region', { name: /scrolls sideways/ }).count())
    throw new Error(`${label}: the day chart scrolls sideways at ${viewport}`);
  // Spending booked for later days is outlined and keyed.
  const booked = stats.byDay.some((d) => d.day > stats.today && Number(d.counted) + Number(d.leftOut) > 0);
  if (booked !== keys.some((k) => k.trim() === 'Booked for later days'))
    throw new Error(`${label}: "Booked for later days" key ${booked ? 'missing' : 'without later spending'}`);
  s.note(`${label} days`, { texts, readout: [first, after, picked] });
}
/** The collapsed line while the trip is on: the tab's Left today first, then the pace. */
function wantSummary(stats) {
  return [leftToday(stats), `${euro(stats.averagePerDay)} a day so far`].filter(Boolean).join(' · ');
}
/** "Left today −€22.20" from the tab's budget (the Budget card's figure, held together), or null. */
const leftToday = (stats) =>
  stats.leftToday == null
    ? null
    : `Left\u00a0today\u00a0${Number(stats.leftToday) < 0 ? '−\u2060' : ''}${euro(Math.abs(Number(stats.leftToday)))}`;
/** The "€X of the €Y is left out of the budget" line agrees with the API's leftOut and total. */
async function checkLeftOut(section, stats, label) {
  const note = section.getByText(/is left out of the budget$/);
  if (Number(stats.leftOut) === 0) {
    if (await note.count()) throw new Error(`${label}: a left-out line with nothing left out`);
  } else if ((await note.innerText()) !== `${euro(stats.leftOut)} of the ${euro(stats.total)} is left out of the budget`) {
    throw new Error(`${label}: left-out line reads "${await note.innerText()}"`);
  }
  if (await section.getByText(/ in all/).count()) throw new Error(`${label}: still repeats the total`);
}
/**
 * Average per day agrees with the API, says what it counts and what budget spending it leaves out
 * (so it squares with Left today), and sits beside the budget per day.
 */
async function checkAverage(section, stats, label, mine) {
  const avg = section.getByRole('group', { name: 'Average per day' });
  if (stats.averagePerDay === null) {
    if (await avg.count()) throw new Error(`${label}: an average before the trip`);
    return;
  }
  const text = await avg.innerText();
  if (!text.includes(euro(stats.averagePerDay))) throw new Error(`${label}: average reads "${text}"`);
  if (/under the|over the (line|budget)|Right on/.test(text)) throw new Error(`${label}: average gives a verdict: "${text}"`);
  if (!/Spending in the budget over (\d+ trip days? so far|all \d+ trip days) \(/.test(text))
    throw new Error(`${label}: average doesn't say what it counts: "${text}"`);
  const split = stats.budgetPerDay === null ? null : perDay(stats, mine);
  if (split ? !text.includes(split) : /budget per day/i.test(text))
    throw new Error(`${label}: average should ${split ? `show "${split}"` : 'stand alone'}: "${text}"`);
  const n = stats.notInAverage;
  const parts = [
    [n.beforeTrip, 'before the trip'],
    [n.laterDays, 'booked for later days'],
    [n.afterTrip, 'after the trip'],
  ].filter(([a]) => Number(a) > 0);
  const said = parts.map(([a, w]) => `${euro(a)} ${w}`);
  const note = said.length ? `Not in it: ${said.join(' · ')}` : null;
  if (note ? !text.includes(note) : /Not in it/.test(text))
    throw new Error(`${label}: average should ${note ? `say "${note}"` : 'leave nothing out'}: "${text}"`);
  s.note(`${label} average`, text);
}
const perDay = (stats, mine) =>
  `${mine ? 'Your budget' : 'Budget'} per day, whole trip: ${euro(stats.budgetPerDay)}`;
const euro = (d) => `€${Number(d).toLocaleString('en-US', { minimumFractionDigits: 2 })}`;
let verdict = 'fail';
try {
  const { trips } = await s.gql('{ trips { id name } }');
  const trip = trips.find((t) => t.name === 'Lisbon with the crew') ?? trips[0];
  const { stats, total, budget } = (await s.gql(STATS, { id: trip.id })).trip.expenseSummary;
  stats.leftToday = budget?.leftToday ?? null;
  stats.perDay = budget?.perDay ?? null;
  s.note('stats', stats);
  if (stats.total !== total) throw new Error(`stats total ${stats.total} ≠ Trip total ${total}`);
  const top = stats.byCategory[0];
  if (top.category !== 'Transport') throw new Error(`top category is ${top.category}`);

  await page.goto(`${s.base}/trips/${trip.id}/expenses`);
  await page.evaluate(() => localStorage.removeItem('nislope:spending-stats'));
  await page.reload();
  const section = page.getByRole('region', { name: 'Spending stats' });
  const toggle = section.getByRole('button', { name: /Spending stats/ });
  await section.getByText(wantSummary(stats)).waitFor({ timeout: 10_000 });
  if ((await toggle.getAttribute('aria-expanded')) !== 'false') throw new Error('not collapsed by default');
  await section.scrollIntoViewIfNeeded();
  await s.shot('01-collapsed');

  await toggle.click();
  for (const c of stats.byCategory) {
    const bar = section.getByRole('button', { name: new RegExp(`^${c.category}`) });
    const text = await bar.innerText();
    if (!text.includes(euro(c.amount)) || !text.includes(`${c.percent}%`))
      throw new Error(`bar ${c.category} reads "${text}"`);
  }
  await section.scrollIntoViewIfNeeded();
  await s.shot('02-open');
  if (!stats.before) throw new Error('the seed has no spending before the trip');
  await checkDays(section, stats, 'group');
  await checkAverage(section, stats, 'group', false);
  await checkLeftOut(section, stats, 'group');
  await page.goto(`${s.base}/trips/${trip.id}/expenses?stats=day`);
  await section.getByRole('radiogroup', { name: 'Spending by day' }).waitFor({ timeout: 10_000 });
  await page.waitForTimeout(300);
  await s.shot('02b-by-day');

  await page.reload();
  await section.getByRole('button', { name: /^Food/ }).waitFor({ timeout: 10_000 });
  s.note('remembered', 'open after reload');

  const food = section.getByRole('button', { name: /^Food/ });
  await food.click();
  if ((await food.getAttribute('aria-pressed')) !== 'true') throw new Error('Food bar not pressed');
  const rows = page.getByLabel('Expense list').locator('li, tr').filter({ visible: true });
  await page.getByText(/\d+ of \d+ · €/).first().waitFor({ timeout: 10_000 });
  const listed = await rows.allInnerTexts();
  if (listed.some((r) => /Flights to Lisbon|Apartment balance/.test(r)))
    throw new Error('list not filtered to Food');
  const result = section.getByRole('status');
  const said = await result.innerText();
  if (!/^\d+ Food expenses? in the list below/.test(said)) throw new Error(`status reads "${said}"`);
  await section.scrollIntoViewIfNeeded();
  await s.shot('03-filtered-food');
  await section.getByRole('button', { name: 'Show them' }).click();
  await page.waitForTimeout(300);
  if (!(await page.getByLabel('Expense list').isVisible())) throw new Error('Show them: list not in view');
  const focused = await page.evaluate(() => document.activeElement?.getAttribute('aria-label'));
  if (focused !== 'Expense list') throw new Error(`Show them left focus on ${focused}`);
  await s.shot('03b-show-them');

  // Close it (remembered), then a link with ?stats=open opens it without changing that.
  await toggle.click();
  await page.goto(`${s.base}/trips/${trip.id}/expenses?stats=open`);
  if ((await toggle.getAttribute('aria-expanded')) !== 'true') throw new Error('?stats=open did not open');
  await s.shot('04-link-open');
  await page.goto(`${s.base}/trips/${trip.id}/expenses`);
  await section.waitFor();
  if ((await toggle.getAttribute('aria-expanded')) !== 'false')
    throw new Error('?stats=open changed the remembered choice');

  // The Mine tab: the viewer's share, agreeing with "My trip".
  const mine = (await s.gql(MINE, { id: trip.id })).trip.mySpending;
  mine.stats.leftToday = mine.budget?.leftToday ?? null;
  mine.stats.perDay = mine.budget?.perDay ?? null;
  s.note('mine stats', mine.stats);
  if (mine.stats.total !== mine.total)
    throw new Error(`Mine stats total ${mine.stats.total} ≠ My trip ${mine.total}`);
  const mineTop = mine.stats.byCategory[0];
  await page.goto(`${s.base}/trips/${trip.id}/expenses?tab=mine&stats=open`);
  await section.getByText(wantSummary(mine.stats)).waitFor({ timeout: 10_000 });
  s.note('mine top', mineTop);
  for (const c of mine.stats.byCategory) {
    const bar = section.getByRole('button', { name: new RegExp(`^${c.category}`) });
    const text = await bar.innerText();
    if (!text.includes(euro(c.amount)) || !text.includes(`${c.percent}%`))
      throw new Error(`Mine bar ${c.category} reads "${text}"`);
  }
  await s.shot('05-mine-open');
  await checkDays(section, mine.stats, 'mine');
  await checkAverage(section, mine.stats, 'mine', true);
  await checkLeftOut(section, mine.stats, 'mine');
  await page.goto(`${s.base}/trips/${trip.id}/expenses?tab=mine&stats=day`);
  await section.getByRole('radiogroup', { name: 'Spending by day' }).waitFor({ timeout: 10_000 });
  await page.waitForTimeout(300);
  await s.shot('05b-mine-by-day');

  // Ido's personal "Other" expenses: tapping Other leaves only them in My expenses.
  const other = section.getByRole('button', { name: /^Other/ });
  await other.click();
  if ((await other.getAttribute('aria-pressed')) !== 'true') throw new Error('Other bar not pressed');
  const mineRows = page.getByRole('region', { name: 'My expenses' }).locator('li');
  await page.getByText(/^\d+ of \d+$/).waitFor({ timeout: 10_000 });
  const mineListed = await mineRows.allInnerTexts();
  s.note('mine filtered', mineListed);
  if (mineListed.length === 0 || mineListed.some((r) => !/· Other/.test(r)))
    throw new Error('Mine list not filtered to Other');
  await page.getByRole('region', { name: 'My expenses' }).scrollIntoViewIfNeeded();
  await s.shot('06-mine-filtered-other');
  if ((await toggle.getAttribute('aria-expanded')) !== 'true') throw new Error('Mine stats closed');
  verdict = 'pass';
} catch (e) {
  await s.shot('error').catch(() => undefined);
  s.note('error', String(e));
} finally {
  const { dir, problems } = await s.close(verdict);
  console.log(`${verdict.toUpperCase()} spending-stats (${viewport}). Evidence: ${dir}`);
  if (problems.length) console.log(problems.join('\n'));
  process.exitCode = verdict === 'pass' && !problems.length ? 0 : 1;
}
