#!/usr/bin/env node
// Expenses: Spending stats on the Group tab. Starts collapsed giving the pace against the plan (the
// demo trip is on); opening it
// shows one bar per category matching the API's `expenseSummary.stats` (Transport first in the
// seed: the €640 flight left out of the budget still counts), is remembered after a reload,
// `?stats=open` opens it, and tapping a bar filters the list and says so, with "Show them". Then the Mine tab: its stats match
// `mySpending.stats` (the viewer's share, totalling "My trip"), and a bar filters the Mine list.
// The day chart (both tabs): a bar per trip day plus the seed's Before the trip bar, today marked,
// the budget line (the group's on Group, Ido's Personal budget on Mine) and `?stats=day` scrolled
// to it, its readout on today and on a tapped day. Average per day on both tabs matches the API and
// sits beside that tab's plan, with no verdict. The left-out line matches the API's `leftOut`.
// Leaves the section collapsed.
// Usage: node .claude/skills/verify-nislope/journeys/spending-stats.mjs [mobile|desktop]
import { openSession } from '../scripts/session.mjs';

const viewport = process.argv[2] ?? 'desktop';
const s = await openSession({ run: 'spending-stats', viewport });
const { page } = s;
const FIELDS = `total byCategory { category amount percent } leftOut today budgetPerDay averagePerDay
  byDay { day counted leftOut } before { counted leftOut } after { counted leftOut }`;
const STATS = `query($id: ID!) { trip(id: $id) { expenseSummary { total stats { ${FIELDS} } } } }`;
const MINE = `query($id: ID!) { trip(id: $id) { mySpending { total stats { ${FIELDS} } } } }`;

/** The day chart on screen agrees with the API's stats: bars, Before/After, today, the line. */
async function checkDays(section, stats, label) {
  const bars = section.getByRole('list', { name: 'Spending by day' }).getByRole('listitem');
  const want = stats.byDay.length + (stats.before ? 1 : 0) + (stats.after ? 1 : 0);
  const got = await bars.count();
  if (got !== want) throw new Error(`${label}: ${got} day bars, expected ${want}`);
  const texts = await bars.allTextContents();
  if (stats.before && !texts[0].includes('Before the trip: '))
    throw new Error(`${label}: no Before the trip bar (${texts[0]})`);
  // With a line, every spent trip day says where it stands against it (Before/After never do).
  if (stats.budgetPerDay !== null) {
    stats.byDay.forEach((d, i) => {
      const text = texts[i + (stats.before ? 1 : 0)];
      const spent = Number(d.counted) + Number(d.leftOut) > 0;
      if (spent && !/(over|under|on) the line$/.test(text))
        throw new Error(`${label}: ${d.day} doesn't read against the line: "${text}"`);
    });
    if (stats.before && /the line$/.test(texts[0]))
      throw new Error(`${label}: Before the trip reads against the line`);
  }
  const today = section.locator('li[aria-current="date"]');
  if ((await today.count()) !== 1) throw new Error(`${label}: today not marked once`);
  const line = section.getByText(/^(Your b|B)udget line: /);
  if (stats.budgetPerDay === null) {
    if (await line.count()) throw new Error(`${label}: a budget line without a budget`);
  } else if (!(await line.innerText()).includes(euro(stats.budgetPerDay))) {
    throw new Error(`${label}: line reads "${await line.innerText()}"`);
  }
  // The readout above the chart starts on today and follows a tapped bar.
  const readout = section.getByTestId('day-readout');
  const todayText = await today.getByRole('button').innerText().catch(() => '');
  const first = await readout.innerText();
  if (!first.startsWith('Today, ')) throw new Error(`${label}: readout starts on "${first}"`);
  const firstDay = bars.nth(stats.before ? 1 : 0).getByRole('button');
  await firstDay.click();
  if ((await firstDay.getAttribute('aria-pressed')) !== 'true')
    throw new Error(`${label}: tapped day not pressed`);
  const picked = await readout.innerText();
  if (picked === first || !texts[stats.before ? 1 : 0].endsWith(picked))
    throw new Error(`${label}: readout after a tap reads "${picked}"`);
  s.note(`${label} days`, { texts, readout: [first, picked], todayText });
}
/** The collapsed line: the pace against the tab's plan while the trip is on. */
function wantSummary(stats, mine) {
  const pace = `${euro(stats.averagePerDay)} a day so far`;
  return stats.budgetPerDay === null
    ? pace
    : `${pace} · ${mine ? 'your plan' : 'plan'} ${euro(stats.budgetPerDay)}`;
}
/** The "of it left out of the budget" line agrees with the API's leftOut. */
async function checkLeftOut(section, stats, label) {
  const note = section.getByText(/of it left out of the budget$/);
  if (Number(stats.leftOut) === 0) {
    if (await note.count()) throw new Error(`${label}: a left-out line with nothing left out`);
  } else if ((await note.innerText()) !== `${euro(stats.leftOut)} of it left out of the budget`) {
    throw new Error(`${label}: left-out line reads "${await note.innerText()}"`);
  }
  if (await section.getByText(/ in all/).count()) throw new Error(`${label}: still repeats the total`);
}
/** Average per day agrees with the API and sits beside the tab's plan, never a verdict. */
async function checkAverage(section, stats, label, mine) {
  const avg = section.getByRole('group', { name: 'Average per day' });
  if (stats.averagePerDay === null) {
    if (await avg.count()) throw new Error(`${label}: an average before the trip`);
    return;
  }
  const text = await avg.innerText();
  if (!text.includes(euro(stats.averagePerDay))) throw new Error(`${label}: average reads "${text}"`);
  if (/under|over|Right on/.test(text)) throw new Error(`${label}: average gives a verdict: "${text}"`);
  const plan =
    stats.budgetPerDay === null
      ? null
      : `${mine ? 'Your plan' : 'Plan'}: ${euro(stats.budgetPerDay)} a day`;
  if (plan ? !text.includes(plan) : /plan/i.test(text))
    throw new Error(`${label}: average should ${plan ? `show "${plan}"` : 'stand alone'}: "${text}"`);
  s.note(`${label} average`, text);
}
const euro = (d) => `€${Number(d).toLocaleString('en-US', { minimumFractionDigits: 2 })}`;
let verdict = 'fail';
try {
  const { trips } = await s.gql('{ trips { id name } }');
  const trip = trips.find((t) => t.name === 'Lisbon with the crew') ?? trips[0];
  const { stats, total } = (await s.gql(STATS, { id: trip.id })).trip.expenseSummary;
  s.note('stats', stats);
  if (stats.total !== total) throw new Error(`stats total ${stats.total} ≠ Trip total ${total}`);
  const top = stats.byCategory[0];
  if (top.category !== 'Transport') throw new Error(`top category is ${top.category}`);

  await page.goto(`${s.base}/trips/${trip.id}/expenses`);
  await page.evaluate(() => localStorage.removeItem('nislope:spending-stats'));
  await page.reload();
  const section = page.getByRole('region', { name: 'Spending stats' });
  const toggle = section.getByRole('button', { name: /Spending stats/ });
  await section.getByText(wantSummary(stats, false)).waitFor({ timeout: 10_000 });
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
  await section.getByRole('list', { name: 'Spending by day' }).waitFor({ timeout: 10_000 });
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
  await result.getByRole('button', { name: 'Show them' }).click();
  await page.waitForTimeout(300);
  if (!(await page.getByLabel('Expense list').isVisible())) throw new Error('Show them: list not in view');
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
  s.note('mine stats', mine.stats);
  if (mine.stats.total !== mine.total)
    throw new Error(`Mine stats total ${mine.stats.total} ≠ My trip ${mine.total}`);
  const mineTop = mine.stats.byCategory[0];
  await page.goto(`${s.base}/trips/${trip.id}/expenses?tab=mine&stats=open`);
  await section.getByText(wantSummary(mine.stats, true)).waitFor({ timeout: 10_000 });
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
  await section.getByRole('list', { name: 'Spending by day' }).waitFor({ timeout: 10_000 });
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
