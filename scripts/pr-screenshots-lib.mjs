/**
 * Shared rules for PR screenshots (docs/design-rules.md §3): which changed files are UI, which web
 * screens a change shows, and whether a PR description has the screenshots it needs. Used by
 * scripts/pr-screenshots-web.mjs and scripts/check-pr-screenshots.mjs; tested in
 * pr-screenshots-lib.test.mjs (`pnpm test:scripts`).
 */

/** The main signed-in screens, shown when a change touches shared web UI (components, styles). */
export const MAIN_SCREENS = [
  '/',
  '/trips/:trip/overview',
  '/trips/:trip/itinerary',
  '/trips/:trip/bookings',
  '/trips/:trip/bookings/:booking',
  '/trips/:trip/proposals',
  '/trips/:trip/expenses',
  '/trips/:trip/members',
];

/** Screens that are shown signed out (the public routes in apps/web/src/App.tsx). */
const PUBLIC =
  /^\/(sign-in|sign-up|forgot-password|reset-password|join|privacy|delete-account|no-such-page)(\/|\?|$)/;

/**
 * A changed page file (under apps/web/src/pages/) → the screens it shows; every matching line
 * counts. Dialogs and sections that open from the URL (`?add`, `?calendar`, `?stats=open`) are
 * screens too.
 */
const PAGE_SCREENS = [
  [/^(TripsPage|CreateTripDialog)\.tsx$|^trips\//, ['/']],
  [/^(OverviewPage\.tsx|overview\/)/, ['/trips/:trip/overview']],
  [/^(ItineraryPage\.tsx|itinerary\/)/, ['/trips/:trip/itinerary']],
  [/^(BookingsPage\.tsx|bookings\/)/, ['/trips/:trip/bookings']],
  [/^BookingDetailPage\.tsx$/, ['/trips/:trip/bookings/:booking']],
  [/^ProposalsPage\.tsx$/, ['/trips/:trip/proposals']],
  [/^(ExpensesPage\.tsx|expenses\/)/, ['/trips/:trip/expenses']],
  [/^MembersPage\.tsx$/, ['/trips/:trip/members']],
  [/^WelcomePage\.tsx$/, ['/welcome']],
  [/^AiAssistantsPage\.tsx$/, ['/settings/ai']],
  [/^settings\//, ['/settings']],
  [/^SignInPage\.tsx$/, ['/sign-in', '/sign-up']],
  [/^ForgotPasswordPage\.tsx$/, ['/forgot-password']],
  [/^ResetPasswordPage\.tsx$/, ['/reset-password/example-token']],
  [/^PrivacyPage\.tsx$/, ['/privacy']],
  [/^DeleteAccountPage\.tsx$/, ['/delete-account']],
  [/^NotFoundPage\.tsx$/, ['/no-such-page']],
  [
    /^itinerary\/(ActivityDialog|ActivityFormDialog)\.tsx$/,
    [
      '/trips/:trip/itinerary?activity=:activity',
      '/trips/:trip/itinerary?edit=:activity',
      '/trips/:trip/itinerary?add',
    ],
  ],
  [/^expenses\/AddExpenseDialog\.tsx$/, ['/trips/:trip/expenses?add']],
  [/^expenses\/Categories\.tsx$/, ['/trips/:trip/expenses?categories']],
  // Spending stats open from the link, so the screenshot shows them expanded (Group and Mine).
  [
    /^(ExpensesPage\.tsx|expenses\/SpendingStats\.tsx)$/,
    ['/trips/:trip/expenses?stats=open', '/trips/:trip/expenses?tab=mine&stats=open'],
  ],
  [/^bookings\/(AddBookingDialog|BookingForm)\.tsx$/, ['/trips/:trip/bookings?add']],
  [/^bookings\/CalendarDialog\.tsx$/, ['/trips/:trip/bookings?calendar']],
];

const isTest = (f) => /(\.test\.|\/__tests__\/|\/test-setup\.)/.test(f);

/** A file whose change can alter how the website looks. */
export const isWebUi = (f) =>
  /^apps\/web\/src\/.+\.(tsx|css)$/.test(f) && !isTest(f) && !f.startsWith('apps/web/src/gql/');

/** A file whose change can alter how the phone app looks. */
export const isAppUi = (f) =>
  /^apps\/mobile\/(app|src\/components|src\/theme)\/.+\.tsx?$/.test(f) && !isTest(f);

export const isPublicScreen = (route) => PUBLIC.test(route);

/** HTML comments hide the template's hints; they never count. */
const stripComments = (body) => (body ?? '').replace(/<!--[\s\S]*?-->/g, '');

/**
 * Routes named in the PR description: `Screens: /trips/:trip/expenses, /settings/ai` for the
 * website, `App screens: /trips/:trip/expenses/add` for the phone app.
 */
export function screensFromBody(body, label = 'Screens') {
  const out = [];
  const line = new RegExp(`^[ \\t>*-]*${label}?:[ \\t]*(.+)$`, 'gim');
  for (const [, list] of stripComments(body).matchAll(line)) {
    for (const item of list.split(/[\s,]+/)) {
      const route = item.replace(/^`|`$/g, '');
      if (route.startsWith('/')) out.push(route);
    }
  }
  return out;
}

/** The web screens to take for a change: its pages, or the main screens for a shared change. */
export function webScreens(files, body) {
  const screens = new Set();
  let shared = false;
  for (const file of files.filter(isWebUi)) {
    const page = /^apps\/web\/src\/pages\/(.+)$/.exec(file)?.[1];
    const matches = page ? PAGE_SCREENS.filter(([pattern]) => pattern.test(page)) : [];
    if (matches.length === 0) shared = true;
    for (const [, routes] of matches) routes.forEach((s) => screens.add(s));
  }
  if (shared && screens.size === 0) MAIN_SCREENS.forEach((s) => screens.add(s));
  screensFromBody(body).forEach((s) => screens.add(s));
  return [...screens];
}

/** The phone app's main signed-in screens, shown when a change touches shared app UI. */
export const MAIN_APP_SCREENS = [
  '/',
  '/trips/:trip/overview',
  '/trips/:trip/itinerary',
  '/trips/:trip/bookings',
  '/trips/:trip/proposals',
  '/trips/:trip/expenses',
];

/**
 * The app screen an Expo Router file shows: `apps/mobile/app/(app)/trips/[id]/expenses/add.tsx` →
 * `/trips/:trip/expenses/add`. Groups like `(app)` aren't in the URL; `index` is its folder. A
 * layout returns null (it frames several screens), and so does a screen that needs a token, except
 * a reset link's (`reset-password/[token]` → `/reset-password/:reset`, minted for the screenshot).
 */
export function appRoute(file) {
  const path = /^apps\/mobile\/app\/(.+)\.tsx$/.exec(file)?.[1];
  if (!path) return null;
  const parts = path.split('/').filter((p) => !/^\(.+\)$/.test(p));
  const last = parts.at(-1);
  if (last.startsWith('_') || last.startsWith('+')) return null;
  if (last === 'index') parts.pop();
  const params = {
    '[id]': ':trip',
    '[bookingId]': ':booking',
    '[expenseId]': ':expense',
    '[placeId]': ':place',
  };
  if (parts[0] === 'reset-password') params['[token]'] = ':reset';
  const route = parts.map((p) => params[p] ?? p);
  if (route.some((p) => /^\[.+\]$/.test(p))) return null;
  return `/${route.join('/')}`;
}

/**
 * App files that also show a screen opened by a link with a parameter (the app has no clicks in
 * its PR flow either): an expanded Spending stats section opens from `?stats=open`, on Mine with
 * `?tab=mine&stats=open`.
 */
const MINE_STATS = '/trips/:trip/expenses?tab=mine&stats=open';
const APP_LINK_SCREENS = [
  [
    /^apps\/mobile\/(app\/\(app\)\/trips\/\[id\]\/expenses\/index|src\/components\/expenses\/SpendingStats)\.tsx$/,
    ['/trips/:trip/expenses', '/trips/:trip/expenses?stats=open', MINE_STATS],
  ],
  [/^apps\/mobile\/src\/components\/expenses\/MineList\.tsx$/, [MINE_STATS]],
];

/** The app screens to take for a change: its screens, or the main screens for a shared change. */
export function appScreens(files, body) {
  const screens = new Set();
  let shared = false;
  const routes = [];
  for (const file of files.filter(isAppUi)) {
    const linked = APP_LINK_SCREENS.filter(([re]) => re.test(file)).flatMap(([, r]) => r);
    const route = appRoute(file);
    if (route) routes.push(route);
    else if (linked.length === 0) shared = true;
    routes.push(...linked);
  }
  routes.sort().forEach((s) => screens.add(s));
  if (shared && screens.size === 0) MAIN_APP_SCREENS.forEach((s) => screens.add(s));
  screensFromBody(body, 'App screens').forEach((s) => screens.add(s));
  return [...screens];
}

/**
 * A route with the demo data's ids filled in (`:trip`, `:booking`, `:expense`, `:place`,
 * `:activity`, `:day`, tomorrow on the demo trip, and `:reset`, a reset link token), or null when the
 * demo data has nothing for one of them.
 */
export function fillRoute(route, ids) {
  const keys = {
    ':trip': 'trip',
    ':booking': 'booking',
    ':expense': 'expense',
    ':place': 'place',
    ':activity': 'activity',
    ':day': 'day',
    ':reset': 'reset',
  };
  let missing = false;
  const path = route.replace(/:(trip|booking|expense|place|activity|day|reset)\b/g, (m) => {
    const id = ids[keys[m]];
    if (!id) missing = true;
    return id ?? '';
  });
  return missing ? null : path;
}

/**
 * A file-name-safe name for a screen: `/trips/:trip/expenses?add=1` → `expenses-add-1`. A
 * placeholder given as a query value is left out, so the web's `expenses?edit=:expense` and the
 * app's `expenses/:expense` share the name `expenses-edit` (one row in the table).
 */
export function screenName(route) {
  if (route === '/') return 'trips';
  return (
    route
      .replace(/=:(trip|booking|expense|activity|day)\b/g, '')
      .replace(/^\/trips\/:trip\/?/, '')
      .replace(/\/:reset\b/g, '')
      .replace(/:booking/g, 'detail')
      .replace(/:expense/g, 'edit')
      .replace(/\/place\/:place/g, '/place-details')
      .replace(/[^a-z0-9]+/gi, '-')
      .replace(/^-+|-+$/g, '')
      .toLowerCase() || 'trip'
  );
}

/**
 * A screen asked for in Hebrew (`?lang=he`): the route without it, for the app, which can't switch
 * language from a link (it restarts to turn right to left). Null for any other route.
 */
export function hebrewRoute(route) {
  if (!/[?&]lang=he(&|$)/.test(route)) return null;
  return route
    .replace(/([?&])lang=he(&|$)/, (_, before, after) => (after ? before : ''))
    .replace(/\?$/, '');
}

/** The "## Screenshots" section of a PR description, comments removed. */
function screenshotSection(body) {
  const text = stripComments(body);
  const start = text.search(/^##\s+Screenshots.*$/m);
  if (start < 0) return '';
  const rest = text.slice(start).replace(/^.*\n?/, '');
  const end = rest.search(/^##\s/m);
  return end < 0 ? rest : rest.slice(0, end);
}

const hasImage = (cell) =>
  /<img\s|!\[[^\]]*\]\([^)]+\)|github\.com\/user-attachments\//i.test(cell);
const cells = (row) =>
  row
    .trim()
    .replace(/^\||\|$/g, '')
    .split('|')
    .map((c) => c.trim());

/** Which platforms have at least one screenshot in their column of a table in the section. */
function platformsWithImages(section) {
  const found = { web: false, app: false };
  const lines = section.split('\n');
  for (let i = 0; i + 1 < lines.length; i++) {
    if (!lines[i].trim().startsWith('|') || !/^\s*\|?\s*:?-{3,}/.test(lines[i + 1])) continue;
    const header = cells(lines[i]);
    const columns = header.map((h) =>
      /web/i.test(h) ? 'web' : /\bapp\b|phone/i.test(h) ? 'app' : null,
    );
    for (let j = i + 2; j < lines.length && lines[j].trim().startsWith('|'); j++) {
      cells(lines[j]).forEach((cell, k) => {
        if (columns[k] && hasImage(cell)) found[columns[k]] = true;
      });
    }
  }
  return found;
}

/**
 * Whether a PR's description shows the screenshots its change needs: for each platform whose UI
 * changed, an image in that platform's column, or "Web: no change" / "App: no change" (or "No UI
 * change") in the Screenshots section. Returns the problems ({ platform, message }); [] when fine.
 */
export function checkScreenshots({ files, body }) {
  const needs = { web: files.some(isWebUi), app: files.some(isAppUi) };
  const section = screenshotSection(body);
  if (/\bno (ui|visual) changes?\b/i.test(section)) return [];
  const images = platformsWithImages(section);
  const noChange = {
    web: /\bweb\s*:\s*no changes?\b/i.test(section),
    app: /\b(app|phone app|mobile)\s*:\s*no changes?\b/i.test(section),
  };
  const problems = [];
  if (needs.web && !images.web && !noChange.web)
    problems.push({
      platform: 'web',
      message:
        'The website changed but the Screenshots section has no web screenshot. The PR screenshots workflow adds them for the screens it can reach (name others in a `Screens: /route` line), or run `pnpm pr:screenshots`, or write "Web: no change" if nothing visible changed.',
    });
  if (needs.app && !images.app && !noChange.app)
    problems.push({
      platform: 'app',
      message:
        'The phone app changed but the Screenshots section has no app screenshot. The Mobile smoke test adds them for the changed screens when it passes (name others in an `App screens: /route` line); otherwise take them on an emulator and run `pnpm pr:screenshots qa-output/pr --pr <number>`, or write "App: no change" if nothing visible changed.',
    });
  return problems;
}

/**
 * Files that set up the state the screenshots are taken in: the demo account's seed data (both the
 * web and the app screenshots sign in as it) and the Maestro flows that drive the app first.
 */
export const isDemoState = (f) =>
  f === 'apps/api/prisma/seed.ts' || /^apps\/mobile\/\.maestro\/.+\.ya?ml$/.test(f);

/**
 * Whether a UI change says how its screenshots come to show the feature in use (docs/design-rules.md
 * §3): the screenshots are taken in the demo account, so a feature that needs state (a budget, a home
 * currency, a settled debt) only shows when the seed or a flow sets that state up. Passes when the
 * PR changes the seed or a Maestro flow, or when the Screenshots section has a `Demo data:` line that
 * says what in the existing demo data shows it ("Demo data: the Lisbon trip's budget of €2,400").
 * Returns the problems ({ platform: 'state', message }); [] when fine or when no UI changed.
 */
export function checkDemoState({ files, body }) {
  const section = screenshotSection(body);
  if (/\bno (ui|visual) changes?\b/i.test(section)) return [];
  const shown =
    (files.some(isWebUi) && !/\bweb\s*:\s*no changes?\b/i.test(section)) ||
    (files.some(isAppUi) && !/\b(app|phone app|mobile)\s*:\s*no changes?\b/i.test(section));
  if (!shown || files.some(isDemoState)) return [];
  const said = section.match(/^\s*[-*]?\s*\**demo data\**\s*:\**\s*(.*)$/im)?.[1].trim() ?? '';
  const explained =
    said.split(/\s+/).filter(Boolean).length >= 3 && !/^(no changes?|none|n\/?a)\.?$/i.test(said);
  if (explained) return [];
  return [
    {
      platform: 'state',
      message:
        'The UI changed, but nothing says how the screenshots show it in use. The screenshots are taken in the demo account, so set up the state the feature needs in `apps/api/prisma/seed.ts` (or a Maestro flow under `apps/mobile/.maestro/`), or add a `Demo data:` line to the Screenshots section saying what in the existing demo data shows it (for example "Demo data: the Lisbon trip already has a budget, so Left today shows").',
    },
  ];
}
