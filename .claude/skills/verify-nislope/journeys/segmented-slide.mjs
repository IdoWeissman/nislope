#!/usr/bin/env node
// Segmented controls: the white highlight slides to the chosen segment (200ms ease-out, no
// overshoot) and moves instantly under reduced motion. Drives the Proposals status tabs.
// Usage: node .claude/skills/verify-nislope/journeys/segmented-slide.mjs [mobile|desktop]
import { openSession } from '../scripts/session.mjs';

const viewport = process.argv[2] ?? 'desktop';
const s = await openSession({ run: 'segmented-slide', viewport });
const { page } = s;
let verdict = 'fail';

// Where the highlight is, and where the selected tab is, in px from the track's left edge.
const positions = () =>
  page.getByRole('tablist', { name: 'Status' }).evaluate((track) => {
    const hl = track.querySelector('[data-testid="segmented-highlight"]');
    const tab = track.querySelector('[aria-selected="true"]');
    const x = new DOMMatrixReadOnly(getComputedStyle(hl).transform).m41;
    return { x, width: hl.getBoundingClientRect().width, tabX: tab.offsetLeft, tabWidth: tab.offsetWidth };
  });

try {
  const { trips } = await s.gql('{ trips { id name } }');
  const trip = trips[0];
  s.note('trip', trip);
  await page.goto(`${s.base}/trips/${trip.id}/proposals`);
  const tabs = page.getByRole('tablist', { name: 'Status' });
  await tabs.waitFor();
  const all = tabs.getByRole('tab');
  const count = await all.count();
  if (count < 3) throw new Error(`expected 3+ status tabs, found ${count}`);
  await tabs.scrollIntoViewIfNeeded();
  await s.shot('01-settled-first');
  const first = await positions();
  if (Math.abs(first.x - first.tabX) > 1) throw new Error(`highlight not under the first tab: ${JSON.stringify(first)}`);

  // Choose the last tab and freeze the slide halfway to photograph it.
  await all.nth(count - 1).click();
  const timing = await page.evaluate(() => {
    const all = document.getAnimations();
    const t = all.find((a) => a.transitionProperty === 'transform');
    if (!t) return null;
    // 40ms in: the ease-out covers most of the distance early, so this is visibly halfway.
    all.forEach((a) => {
      a.pause();
      a.currentTime = 40;
    });
    const { duration, easing } = t.effect.getTiming();
    return { duration, easing };
  });
  if (!timing) throw new Error('no transform transition ran: the highlight jumped');
  s.note('transition', timing);
  if (timing.duration !== 200) throw new Error(`slide took ${timing.duration}ms, not 200`);
  if (!/cubic-bezier\(0\.2, 0\.8, 0\.2, 1\)/.test(timing.easing)) throw new Error(`easing ${timing.easing}`);
  const mid = await positions();
  s.note('mid-slide', mid);
  if (!(mid.x > first.x + 1 && mid.x < mid.tabX - 1)) throw new Error(`not mid-slide: ${JSON.stringify(mid)}`);
  await s.shot('02-mid-slide');

  await page.evaluate(() => document.getAnimations().forEach((a) => a.play()));
  await page.waitForTimeout(400);
  const settled = await positions();
  s.note('settled', settled);
  if (Math.abs(settled.x - settled.tabX) > 1 || Math.abs(settled.width - settled.tabWidth) > 1)
    throw new Error(`highlight not under the chosen tab: ${JSON.stringify(settled)}`);
  await s.shot('03-settled-last');

  // Keyboard is unchanged: Home goes back to the first tab, which keeps focus.
  await all.nth(count - 1).press('Home');
  if ((await all.nth(0).getAttribute('aria-selected')) !== 'true') throw new Error('Home did not select the first tab');

  // Reduced motion: no transition, the highlight lands at once.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.waitForTimeout(400);
  await all.nth(count - 1).click();
  const running = await page.evaluate(() =>
    document
      .getAnimations()
      .filter((a) => a.transitionProperty === 'transform')
      .map((a) => a.effect.getTiming().duration),
  );
  await page.waitForTimeout(50);
  const instant = await positions();
  const css = await tabs.evaluate((t) => {
    const cs = getComputedStyle(t.querySelector('[data-testid="segmented-highlight"]'));
    return { property: cs.transitionProperty, duration: cs.transitionDuration };
  });
  s.note('reduced motion', { running, css, ...instant });
  if (running.some((d) => d > 1) || Math.abs(instant.x - instant.tabX) > 1)
    throw new Error('highlight still slides under reduced motion');
  await s.shot('04-reduced-motion');
  verdict = 'pass';
} catch (e) {
  await s.shot('error').catch(() => undefined);
  s.note('error', String(e));
} finally {
  const { dir, problems } = await s.close(verdict);
  console.log(`${verdict.toUpperCase()} segmented-slide (${viewport}). Evidence: ${dir}`);
  if (problems.length) console.log(problems.join('\n'));
  process.exitCode = verdict === 'pass' && !problems.length ? 0 : 1;
}
