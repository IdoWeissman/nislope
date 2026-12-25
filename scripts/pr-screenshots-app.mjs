#!/usr/bin/env node
/**
 * Writes a Maestro flow that screenshots the phone app screens a pull request changed, for the
 * Mobile smoke test (apps/mobile/.maestro/ci.sh runs it on the emulator after the smoke flow).
 *
 *   node scripts/pr-screenshots-app.mjs --pr 85 --flow pr-screens.yaml
 *
 * Which screens: each changed Expo Router screen (apps/mobile/app/…), the main screens for a change
 * to shared app UI (components, theme), and any route in an `App screens: /route` line in the PR
 * description. The flow signs in with the demo account and opens each screen by its link
 * (ogdan://trips/<id>/expenses/add); `:trip`, `:booking` and `:place` become the demo trip, a
 * booking and a place it uses, looked up from the API (API_URL, default http://localhost:4000). Screenshots are named for the
 * screen (`expenses-add.png`), the same names the web ones get, so both land in one table row.
 * A route with `?lang=he` is taken with the app switched to Hebrew (`members-lang-he.png`).
 * Writes no flow when the change shows no app screen.
 */
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { appScreens, fillRoute, hebrewRoute, screenName } from './pr-screenshots-lib.mjs';

const args = process.argv.slice(2);
const value = (name) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const pr = value('pr');
const flow = value('flow');
if (!pr || !flow) {
  console.error('Usage: node scripts/pr-screenshots-app.mjs --pr <number> --flow <file.yaml>');
  process.exit(1);
}
const API = (process.env.API_URL ?? 'http://localhost:4000').replace(/\/$/, '');

const gh = (ghArgs) =>
  execFileSync('gh', ghArgs, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }).trim();
const repo =
  process.env.GITHUB_REPOSITORY ||
  gh(['repo', 'view', '--json', 'nameWithOwner', '-q', '.nameWithOwner']);
const files = gh(['api', '--paginate', `repos/${repo}/pulls/${pr}/files`, '-q', '.[].filename'])
  .split('\n')
  .filter(Boolean);
const body = gh(['api', `repos/${repo}/pulls/${pr}`, '-q', '.body // ""']);

const screens = appScreens(files, body);
if (screens.length === 0) {
  console.log('No app screens to take: the change has no app UI and names no App screens.');
  process.exit(0);
}

/** The demo trip and one of its bookings, as the app's own sign-in sees them. */
async function discover() {
  const q = async (query, variables, token) => {
    const res = await fetch(`${API}/graphql`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ query, variables }),
    });
    const json = await res.json();
    if (json.errors?.length) throw new Error(json.errors[0].message);
    return json.data;
  };
  const { createMobileSession } = await q(
    'mutation($input: SignInInput!) { createMobileSession(input: $input) { token } }',
    { input: { email: 'demo@nislope.app', password: 'nislope-demo' } },
  );
  const token = createMobileSession.token;
  const { trips } = await q('{ trips { id name } }', {}, token);
  const trip = (trips.find((t) => t.name === 'Lisbon with the crew') ?? trips[0])?.id ?? null;
  const found = trip
    ? (
        await q(
          'query($id: ID!) { trip(id: $id) { bookings { id place { id details { openingHours } } } expenses { id isSettlement } days { id activities { id link description } } } }',
          { id: trip },
          token,
        )
      ).trip
    : null;
  const booking = found?.bookings[0]?.id ?? null;
  const expense = found?.expenses.find((e) => !e.isSettlement)?.id ?? null;
  // A place the trip uses (the demo seed adds them when the API serves demo places), one with
  // opening hours when there is one, so the screenshot shows them.
  const placed = found?.bookings.filter((b) => b.place) ?? [];
  const place =
    (placed.find((b) => b.place.details?.openingHours.length) ?? placed[0])?.place.id ?? null;
  // An activity with notes and a link, so its sheet shows both.
  const planned = found?.days.flatMap((d) => d.activities) ?? [];
  const activity = (planned.find((a) => a.link && a.description) ?? planned[0])?.id ?? null;
  // Tomorrow: the seed puts today third.
  const day = found?.days[3]?.id ?? null;
  return { trip, booking, expense, place, activity, day, reset: resetLink() };
}

/**
 * A working reset link token for a seeded friend (never the demo account, whose password is never
 * reset), so App reset password shows its form rather than "expired". Minted with the API's own
 * secret and database (apps/api/scripts/reset-link.ts); null when that isn't possible here.
 */
function resetLink() {
  try {
    const out = execFileSync(
      'pnpm',
      ['--silent', '--filter', '@ogdan/api', 'reset:link', 'maya@nislope.app'],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] },
    );
    return out.trim().split('\n').at(-1) || null;
  } catch {
    return null;
  }
}

const ids = await discover();
// Shown signed out, before the demo sign-in: a reset link opens in either state, but signed out
// is how it's usually met.
const signedOut = screens.filter((s) =>
  /^\/(sign-in|sign-up|forgot-password|reset-password\/:reset)$/.test(s),
);
// Screens asked for in Hebrew (`?lang=he`) are taken last, signed in, after switching the app to
// עברית in Settings (it restarts to turn right to left), then the app goes back to English.
const hebrew = screens.filter((s) => !signedOut.includes(s) && hebrewRoute(s) !== null);
const signedIn = screens.filter((s) => !signedOut.includes(s) && !hebrew.includes(s));

// Lets the screen load and settle before the screenshot (Maestro has no plain sleep).
const settle = [
  '- waitForAnimationToEnd:',
  '    timeout: 5000',
  '- extendedWaitUntil:',
  '    visible: __never_on_screen__',
  '    timeout: 3000',
  '    optional: true',
];
// Opens the app at the sign-in screen. Like the smoke flow, a cold start on the CI emulator now
// and then never gets there, so it launches once more before giving up.
const launch = (option) => [
  '- retry:',
  '    maxRetries: 1',
  '    commands:',
  '      - launchApp:',
  `          ${option}: true`,
  '      - extendedWaitUntil:',
  '          visible: Welcome back.*',
  '          timeout: 30000',
];
const lines = [
  '# Written by scripts/pr-screenshots-app.mjs for this pull request: do not edit.',
  'appId: ${APP_ID}',
  '---',
  ...launch('clearState'),
];
for (const route of signedOut) {
  const path = fillRoute(route, ids);
  if (path === null) {
    console.log(`– ${route}: the demo data has nothing to show it with`);
    continue;
  }
  // These forms focus their first field, so the keyboard would cover half the form: hide it.
  lines.push(
    `- openLink: ogdan:/${path}`,
    ...settle,
    '- hideKeyboard:',
    '    optional: true',
    `- takeScreenshot: ${screenName(route)}`,
  );
}
// Back to a fresh sign-in: a reset link's screen opens in either state, so a link to sign-in would
// leave it under the sign-in screen, and signing in would land on it instead of Your trips.
if (signedOut.length > 0) {
  lines.push(...launch('stopApp'));
}
lines.push(
  '- scrollUntilVisible:',
  '    element: Explore with the demo account',
  '    direction: DOWN',
  '    timeout: 30000',
  '- tapOn: Explore with the demo account',
  // CI's API announces a newer app version, so Your trips opens under the "new version" dialog
  // (the smoke flow screenshots it): close it, or nothing behind it can be found.
  '- extendedWaitUntil:',
  '    visible:',
  '      id: update-dialog',
  '    timeout: 30000',
  '    optional: true',
  '- runFlow:',
  '    when:',
  '      visible:',
  '        id: update-dialog',
  '    commands:',
  '      - tapOn:',
  '          id: dismiss-update',
  '- extendedWaitUntil:',
  '    visible: Your trips',
  '    timeout: 30000',
);
for (const route of signedIn) {
  const path = fillRoute(route, ids);
  if (path === null) {
    console.log(`– ${route}: the demo data has nothing to show it with`);
    continue;
  }
  // Opening a screen by link can fail (a route that doesn't exist); the others still run.
  lines.push(`- openLink: ogdan:/${path}`, ...settle, `- takeScreenshot: ${screenName(route)}`);
}
// Settings → Language, pick one, save; the app restarts in it and opens on Your trips.
const switchLanguage = (field, option, save, home) => [
  '- openLink: ogdan://settings',
  '- scrollUntilVisible:',
  `    element: '${field}: .*'`,
  '    direction: DOWN',
  '    timeout: 30000',
  `- tapOn: '${field}: .*'`,
  `- tapOn: ${option}`,
  '- scrollUntilVisible:',
  `    element: ${save}`,
  '    direction: DOWN',
  '    timeout: 30000',
  `- tapOn: ${save}`,
  '- stopApp',
  '- launchApp',
  '- extendedWaitUntil:',
  `    visible: ${home}`,
  '    timeout: 30000',
];
const hebrewPaths = hebrew
  .map((route) => [route, fillRoute(hebrewRoute(route), ids)])
  .filter(([route, path]) => {
    if (path === null) console.log(`– ${route}: the demo data has nothing to show it with`);
    return path !== null;
  });
if (hebrewPaths.length > 0) {
  lines.push(...switchLanguage('Language', 'עברית', 'Save changes', 'הטיולים שלך'));
  for (const [route, path] of hebrewPaths) {
    lines.push(`- openLink: ogdan:/${path}`, ...settle, `- takeScreenshot: ${screenName(route)}`);
  }
  lines.push(...switchLanguage('שפה', 'English', 'שמירת השינויים', 'Your trips'));
}
writeFileSync(flow, `${lines.join('\n')}\n`);
console.log(`Flow for ${screens.length} app screens: ${screens.join(', ')} → ${flow}`);
