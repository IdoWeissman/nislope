#!/usr/bin/env node
// Switches: the knob slides across the track and the track fades to accent (200ms ease-out), and
// both change instantly under reduced motion. Drives Leave out of budget (Add expense, nothing
// saved) and a Reminders for you switch in Calendar & reminders (turned back afterwards).
// Usage: node .claude/skills/verify-nislope/journeys/switch-slide.mjs [mobile|desktop]
import { openSession } from '../scripts/session.mjs';

const viewport = process.argv[2] ?? 'desktop';
const s = await openSession({ run: 'switch-slide', viewport });
const { page } = s;
let verdict = 'fail';
let restore;

// The knob's offset from its off position in px and the track's colour.
const state = (sw) =>
  sw.evaluate((el) => {
    const track = el.querySelector('[data-testid="switch-track"]');
    const knob = el.querySelector('[data-testid="switch-knob"]');
    // Tailwind's translate-x-* sets the `translate` property; the box shows where it really is.
    return {
      checked: el.getAttribute('aria-checked'),
      x: knob.getBoundingClientRect().left - track.getBoundingClientRect().left - 3,
      color: getComputedStyle(track).backgroundColor,
    };
  });

/** Flips `sw`, freezes the slide 60ms in and checks it is between off and on, then lets it land. */
async function slide(sw, name) {
  const off = await state(sw);
  await sw.click();
  const timing = await page.evaluate(() => {
    const all = document.getAnimations();
    const t = all.find((a) => a.transitionProperty === 'transform' || a.transitionProperty === 'translate');
    const c = all.find((a) => a.transitionProperty === 'background-color');
    if (!t || !c) return null;
    all.forEach((a) => {
      a.pause();
      a.currentTime = 60;
    });
    return { knob: t.effect.getTiming(), track: c.effect.getTiming() };
  });
  if (!timing) throw new Error(`${name}: knob or colour did not transition`);
  for (const part of ['knob', 'track']) {
    const { duration, easing } = timing[part];
    if (duration !== 200) throw new Error(`${name} ${part} took ${duration}ms`);
    if (!/cubic-bezier\(0\.2, 0\.8, 0\.2, 1\)/.test(easing)) throw new Error(`${name} ${part} easing ${easing}`);
  }
  const mid = await state(sw);
  await page.evaluate(() => document.getAnimations().forEach((a) => a.play()));
  await page.waitForTimeout(400);
  const on = await state(sw);
  s.note(name, { off, mid, on });
  if (!(mid.x > off.x + 1 && mid.x < on.x - 1)) throw new Error(`${name}: knob not mid-slide ${JSON.stringify(mid)}`);
  if (Math.abs(on.x - off.x - 18) > 0.5) throw new Error(`${name}: knob travelled ${on.x - off.x}px`);
  if (off.color === on.color || mid.color === on.color) throw new Error(`${name}: colour did not fade`);
}

try {
  const { trips } = await s.gql('{ trips { id name } }');
  const trip = trips.find((t) => t.name === 'Lisbon with the crew') ?? trips[0];
  s.note('trip', trip);

  // Leave out of budget, in the Add expense form.
  await page.goto(`${s.base}/trips/${trip.id}/expenses?add`);
  const budget = page.getByRole('switch', { name: 'Leave out of budget' });
  await budget.waitFor();
  await budget.scrollIntoViewIfNeeded();
  await s.shot('01-budget-off');
  await slide(budget, 'leave out of budget');
  await s.shot('02-budget-on');
  await page.keyboard.press('Escape');

  // A reminder switch in Calendar & reminders.
  await page.goto(`${s.base}/trips/${trip.id}/bookings?calendar`);
  const reminder = page.getByRole('switch', { name: 'Starting soon' });
  await reminder.waitFor();
  await reminder.scrollIntoViewIfNeeded();
  const startedOn = (await reminder.getAttribute('aria-checked')) === 'true';
  if (startedOn) {
    await reminder.click();
    await page.waitForTimeout(400);
  }
  restore = async () => {
    if (((await reminder.getAttribute('aria-checked')) === 'true') !== startedOn) await reminder.click();
    await page.waitForTimeout(500);
  };
  await s.shot('03-reminder-off');
  await slide(reminder, 'starting soon');
  await s.shot('04-reminder-on');

  // Reduced motion: no transition, the knob lands at once.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.waitForTimeout(200);
  await reminder.click();
  const running = await page.evaluate(() =>
    document.getAnimations().map((a) => a.effect.getTiming().duration),
  );
  // The base layer's 1ms collapse still runs; wait past it.
  await page.waitForTimeout(50);
  const instant = await state(reminder);
  s.note('reduced motion', { running, instant });
  if (running.some((d) => d > 1) || instant.x > 0.5) throw new Error('switch still slides under reduced motion');
  await s.shot('05-reduced-motion-off');
  verdict = 'pass';
} catch (e) {
  await s.shot('error').catch(() => undefined);
  s.note('error', String(e));
} finally {
  await restore?.().catch(() => undefined);
  const { dir, problems } = await s.close(verdict);
  console.log(`${verdict.toUpperCase()} switch-slide (${viewport}). Evidence: ${dir}`);
  if (problems.length) console.log(problems.join('\n'));
  process.exitCode = verdict === 'pass' && !problems.length ? 0 : 1;
}
