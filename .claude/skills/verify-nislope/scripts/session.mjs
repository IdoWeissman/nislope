// Shared setup for verification journeys: a signed-in browser page, a GraphQL helper that uses the
// page's own session cookie, and screenshots saved as evidence.
//
//   import { openSession } from '../scripts/session.mjs';
//   const s = await openSession({ run: 'add-expense', viewport: 'mobile' });
//   await s.shot('01-before');          // qa-output/verify/add-expense/01-before.mobile.png
//   const data = await s.gql('{ trips { id name } }');
//   (signedIn: false starts signed out, for sign-in journeys)
//   await s.close();                    // writes qa-output/verify/add-expense/report.mobile.json
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { BASE, launch, signIn } from '../../../../scripts/qa-lib.mjs';

const VIEWPORTS = { desktop: { width: 1440, height: 900 }, mobile: { width: 390, height: 844 } };

export async function openSession({ run, viewport = 'desktop', signedIn = true }) {
  const dir = resolve('qa-output/verify', run);
  mkdirSync(dir, { recursive: true });
  const browser = await launch();
  const page = await (await browser.newContext({ viewport: VIEWPORTS[viewport] })).newPage();
  const problems = [];
  page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
  page.on('console', (m) => m.type() === 'error' && problems.push(`console: ${m.text()}`));
  const steps = [];
  if (signedIn) await signIn(page);
  return {
    page,
    base: BASE,
    async shot(label) {
      const file = `${dir}/${label}.${viewport}.png`;
      await page.screenshot({ path: file, fullPage: false });
      steps.push({ label, file });
      return file;
    },
    async gql(query, variables = {}) {
      const res = await page.evaluate(
        async ([q, v]) =>
          (
            await fetch('/graphql', {
              method: 'POST',
              credentials: 'include',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({ query: q, variables: v }),
            })
          ).json(),
        [query, variables],
      );
      if (res.errors?.length) throw new Error(`GraphQL: ${res.errors[0].message}`);
      return res.data;
    },
    note(label, value) {
      steps.push({ label, value });
    },
    async close(verdict) {
      writeFileSync(
        `${dir}/report.${viewport}.json`,
        JSON.stringify({ run, viewport, verdict, problems, steps }, null, 2),
      );
      await browser.close();
      return { dir, problems };
    },
  };
}
