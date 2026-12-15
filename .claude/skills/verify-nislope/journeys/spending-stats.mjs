#!/usr/bin/env node
// Expenses: Spending stats on the Group tab. Starts collapsed naming the top category; opening it
// shows one bar per category matching the API's `expenseSummary.stats` (Transport first in the
// seed: the €640 flight left out of the budget still counts), is remembered after a reload,
// `?stats=open` opens it, and tapping a bar filters the list. Leaves the section collapsed.
// Usage: node .claude/skills/verify-nislope/journeys/spending-stats.mjs [mobile|desktop]
import { openSession } from '../scripts/session.mjs';

const viewport = process.argv[2] ?? 'desktop';
const s = await openSession({ run: 'spending-stats', viewport });
const { page } = s;
const STATS = `query($id: ID!) { trip(id: $id) {
  expenseSummary { total stats { total byCategory { category amount percent } } } } }`;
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
  await section.getByText(`Most on ${top.category}, ${top.percent}%`).waitFor({ timeout: 10_000 });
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
  await s.shot('03-filtered-food');

  // Close it (remembered), then a link with ?stats=open opens it without changing that.
  await toggle.click();
  await page.goto(`${s.base}/trips/${trip.id}/expenses?stats=open`);
  if ((await toggle.getAttribute('aria-expanded')) !== 'true') throw new Error('?stats=open did not open');
  await s.shot('04-link-open');
  await page.goto(`${s.base}/trips/${trip.id}/expenses`);
  await section.waitFor();
  if ((await toggle.getAttribute('aria-expanded')) !== 'false')
    throw new Error('?stats=open changed the remembered choice');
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
