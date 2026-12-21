#!/usr/bin/env node
// Bookings and Itinerary in Hebrew (one page view each with ?lang=he, nothing saved): the list,
// a flight's detail page, the Add booking dialog, the itinerary board and a day plan read right
// to left in Hebrew.
// Usage: node .claude/skills/verify-nislope/journeys/bookings-itinerary-hebrew.mjs [mobile|desktop]
import { openSession } from '../scripts/session.mjs';

const viewport = process.argv[2] ?? 'desktop';
const s = await openSession({ run: 'bookings-itinerary-hebrew', viewport });
const { page } = s;
let verdict = 'fail';
try {
  const { trips } = await s.gql('{ trips { id } }');
  const trip = trips[0].id;
  const { trip: t } = await s.gql('query($id: ID!) { trip(id: $id) { bookings { id type } } }', {
    id: trip,
  });
  const flight = t.bookings.find((b) => b.type === 'FLIGHT') ?? t.bookings[0];

  await page.goto(`${s.base}/trips/${trip}/bookings?lang=he`);
  await page.getByRole('heading', { name: 'הזמנות', exact: true }).first().waitFor();
  const dir = await page.evaluate(() => document.documentElement.dir);
  if (dir !== 'rtl') throw new Error(`page direction is ${dir}`);
  await s.shot('01-bookings-hebrew');

  await page.goto(`${s.base}/trips/${trip}/bookings/${flight.id}?lang=he`);
  await page.getByText('כל ההזמנות').first().waitFor();
  await s.shot('02-booking-detail-hebrew');

  await page.goto(`${s.base}/trips/${trip}/bookings?lang=he`);
  await page.getByRole('button', { name: 'הוספת הזמנה' }).first().click();
  await page.getByRole('dialog', { name: 'הוספת הזמנה' }).waitFor();
  await s.shot('03-add-booking-hebrew');
  await page.keyboard.press('Escape');

  await page.goto(`${s.base}/trips/${trip}/itinerary?lang=he`);
  await page.getByRole('heading', { name: 'מסלול', exact: true }).first().waitFor();
  await page.getByText('יום 1').first().waitFor();
  await s.shot('04-itinerary-hebrew');

  const check = page.getByRole('button', { name: /^תוכנית היום ל/ }).first();
  if (await check.count()) {
    await check.click();
    await page.getByRole('dialog', { name: /^תוכנית היום/ }).waitFor();
    await s.shot('05-day-plan-hebrew');
    await page.keyboard.press('Escape');
  } else s.note('day-plan', 'no day check on screen; skipped');
  verdict = 'pass';
} catch (e) {
  await s.shot('error').catch(() => undefined);
  s.note('error', String(e));
} finally {
  const { dir, problems } = await s.close(verdict);
  console.log(`${verdict.toUpperCase()} bookings-itinerary-hebrew (${viewport}). Evidence: ${dir}`);
  if (problems.length) console.log(problems.join('\n'));
  process.exitCode = verdict === 'pass' && !problems.length ? 0 : 1;
}
