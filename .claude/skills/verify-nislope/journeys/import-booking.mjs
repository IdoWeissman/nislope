#!/usr/bin/env node
// Bookings: paste an invented confirmation email, let the rule-based parser read it (no AI key
// needed), save the found booking, prove it in the list and the API, then delete it.
// Usage: node .claude/skills/verify-nislope/journeys/import-booking.mjs [mobile|desktop]
import { openSession } from '../scripts/session.mjs';

const viewport = process.argv[2] ?? 'desktop';
const s = await openSession({ run: 'import-booking', viewport });
const { page } = s;
const code = `VF-${Date.now() % 100000}`;
const email = `Subject: Booking confirmation for Verify fado night\nTickets x4 · 16 May 2027 at 20:00 · Order #${code} · Total €120.00`;
let tripId;
let verdict = 'fail';
try {
  const { trips } = await s.gql('{ trips { id } }');
  tripId = trips[0].id;
  await page.goto(`${s.base}/trips/${tripId}/bookings`);
  await page.getByRole('button', { name: 'Add booking' }).first().click();
  await page.getByRole('button', { name: 'Paste email text' }).click();
  await page.getByRole('textbox', { name: 'Confirmation email' }).fill(email);
  await s.shot('01-pasted');
  await page.getByRole('button', { name: 'Read text' }).click();
  await page.getByRole('button', { name: /^Review 1 booking/ }).click();
  await s.shot('02-review');
  await page.getByRole('button', { name: /^Save 1 booking/ }).click();
  await page.waitForURL(/\/bookings\/[^/]+$/);
  await s.shot('03-saved');
  const { trip } = await s.gql('query($id: ID!) { trip(id: $id) { bookings { id title confirmationCode } } }', { id: tripId });
  const saved = trip.bookings.find((b) => b.confirmationCode === code);
  if (!saved) throw new Error(`no booking with code ${code}`);
  s.note('stored', saved);
  verdict = 'pass';
} catch (e) {
  await s.shot('error').catch(() => undefined);
  s.note('error', String(e));
} finally {
  if (tripId) {
    const { trip } = await s
      .gql('query($id: ID!) { trip(id: $id) { bookings { id confirmationCode } } }', { id: tripId })
      .catch(() => ({ trip: { bookings: [] } }));
    for (const b of trip.bookings.filter((b) => b.confirmationCode?.startsWith('VF-'))) {
      await s.gql('mutation($id: ID!) { deleteBooking(id: $id) }', { id: b.id }).catch(() => undefined);
      s.note('cleaned up', b.confirmationCode);
    }
  }
  const { dir, problems } = await s.close(verdict);
  console.log(`${verdict.toUpperCase()} import-booking (${viewport}). Evidence: ${dir}`);
  if (problems.length) console.log(problems.join('\n'));
  process.exitCode = verdict === 'pass' && !problems.length ? 0 : 1;
}
