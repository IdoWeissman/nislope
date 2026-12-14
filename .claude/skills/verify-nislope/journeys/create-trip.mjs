#!/usr/bin/env node
// Trips: create a trip through the New trip dialog (dates picked in the calendar popover), land on
// its Overview, prove it in the API, then delete it. Usage: node .claude/skills/verify-nislope/journeys/create-trip.mjs [mobile|desktop]
import { openSession } from '../scripts/session.mjs';

const viewport = process.argv[2] ?? 'desktop';
const s = await openSession({ run: 'create-trip', viewport });
const { page } = s;
const name = `Verify trip ${Date.now()}`;
let verdict = 'fail';
try {
  await page.goto(`${s.base}/`);
  await page.getByRole('button', { name: 'New trip', exact: true }).click();
  await page.getByLabel('Trip name').fill(name);
  // Destination is required. Suggestions come from Open-Meteo's geocoding API, which a sandbox
  // without internet can't reach; typed free text is accepted either way. Don't press Escape:
  // it closes the whole dialog.
  await page.getByRole('combobox', { name: 'Destination' }).fill('Porto, Portugal');
  await page.getByLabel('Start date').click();
  await page.getByRole('button', { name: 'Today', exact: true }).click();
  await page.getByLabel('End date').click();
  // Any enabled day in the open calendar after the start date: the last one shown.
  await page.getByRole('gridcell').getByRole('button').filter({ visible: true }).last().click();
  await page.getByLabel('Currency').click();
  await page.getByRole('option', { name: /^EUR/ }).click();
  await s.shot('01-filled');
  await page.getByRole('button', { name: 'Create trip' }).click();
  await page.waitForURL(/\/trips\/[^/]+\/overview/);
  await s.shot('02-overview');
  const { trips } = await s.gql('{ trips { id name currency } }');
  const trip = trips.find((t) => t.name === name);
  if (!trip || trip.currency !== 'EUR') throw new Error(`not stored: ${JSON.stringify(trip)}`);
  s.note('stored', trip);
  verdict = 'pass';
} catch (e) {
  await s.shot('error').catch(() => undefined);
  s.note('error', String(e));
} finally {
  const { trips } = await s.gql('{ trips { id name } }').catch(() => ({ trips: [] }));
  for (const t of trips.filter((t) => t.name.startsWith('Verify trip '))) {
    await s.gql('mutation($id: ID!) { deleteTrip(id: $id) }', { id: t.id }).catch(() => undefined);
    s.note('cleaned up', t.name);
  }
  const { dir, problems } = await s.close(verdict);
  console.log(`${verdict.toUpperCase()} create-trip (${viewport}). Evidence: ${dir}`);
  if (problems.length) console.log(problems.join('\n'));
  process.exitCode = verdict === 'pass' && !problems.length ? 0 : 1;
}
