import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  MAIN_APP_SCREENS,
  MAIN_SCREENS,
  appRoute,
  appScreens,
  checkDemoState,
  checkScreenshots,
  fillRoute,
  isAppUi,
  isPublicScreen,
  isWebUi,
  screenName,
  hebrewRoute,
  screensFromBody,
  webScreens,
} from './pr-screenshots-lib.mjs';

const img = '<img src="https://raw.githubusercontent.com/o/r/abc/b/x.png" width="240" alt="x">';
const template = (row) => `## What & why

Something.

## Screenshots (UI changes)

<!-- Name routes in a Screens: /route line. -->

<!-- pr-screenshots:start -->

| Screen | Web · desktop | Web · 390px | App |
| ------ | ------------- | ----------- | --- |
${row}

<!-- pr-screenshots:end -->

## Checklist

- [ ] App: no change (the checklist doesn't count)
`;

test('tells UI files from the rest', () => {
  assert.ok(isWebUi('apps/web/src/pages/ExpensesPage.tsx'));
  assert.ok(isWebUi('apps/web/src/styles.css'));
  assert.ok(!isWebUi('apps/web/src/pages/SignInPage.test.tsx'));
  assert.ok(!isWebUi('apps/web/src/lib/money.ts'));
  assert.ok(!isWebUi('apps/web/src/gql/graphql.tsx'));
  assert.ok(isAppUi('apps/mobile/app/(app)/trips/[id]/expenses.tsx'));
  assert.ok(isAppUi('apps/mobile/src/theme/tokens.ts'));
  assert.ok(!isAppUi('apps/mobile/src/__tests__/tokens.test.ts'));
  assert.ok(!isAppUi('apps/mobile/src/lib/apollo.ts'));
});

test('picks the screens a change shows', () => {
  assert.deepEqual(webScreens(['apps/web/src/pages/expenses/AddExpenseDialog.tsx'], ''), [
    '/trips/:trip/expenses',
    '/trips/:trip/expenses?add',
  ]);
  assert.deepEqual(webScreens(['apps/web/src/pages/expenses/Categories.tsx'], ''), [
    '/trips/:trip/expenses',
    '/trips/:trip/expenses?categories',
  ]);
  assert.deepEqual(webScreens(['apps/web/src/pages/expenses/SpendingStats.tsx'], ''), [
    '/trips/:trip/expenses',
    '/trips/:trip/expenses?stats=open',
    '/trips/:trip/expenses?tab=mine&stats=open',
  ]);
  assert.deepEqual(webScreens(['apps/web/src/pages/itinerary/ActivityDialog.tsx'], ''), [
    '/trips/:trip/itinerary',
    '/trips/:trip/itinerary?activity=:activity',
    '/trips/:trip/itinerary?edit=:activity',
    '/trips/:trip/itinerary?add',
  ]);
  assert.equal(screenName('/trips/:trip/itinerary?activity=:activity'), 'itinerary-activity');
  assert.deepEqual(webScreens(['apps/web/src/pages/bookings/CalendarDialog.tsx'], ''), [
    '/trips/:trip/bookings',
    '/trips/:trip/bookings?calendar',
  ]);
  assert.deepEqual(webScreens(['apps/web/src/components/Button.tsx'], ''), MAIN_SCREENS);
  assert.deepEqual(
    webScreens(
      ['apps/web/src/components/AppLayout.tsx', 'apps/web/src/pages/settings/SettingsPage.tsx'],
      '',
    ),
    ['/settings'],
  );
  assert.deepEqual(
    webScreens(
      ['apps/web/src/components/Button.tsx', 'apps/web/src/pages/MembersPage.tsx'],
      'Screens: /settings/ai',
    ),
    ['/trips/:trip/members', '/settings/ai'],
  );
  assert.deepEqual(webScreens(['apps/api/src/index.ts', 'README.md'], ''), []);
});

test('reads Screens lines, but not from comments', () => {
  assert.deepEqual(screensFromBody('Screens: `/trips/:trip/expenses?add=1`, /privacy\n'), [
    '/trips/:trip/expenses?add=1',
    '/privacy',
  ]);
  assert.deepEqual(screensFromBody('<!-- Screens: /privacy -->'), []);
});

test('names screens and knows the public ones', () => {
  assert.equal(screenName('/'), 'trips');
  assert.equal(screenName('/trips/:trip/expenses?add=1'), 'expenses-add-1');
  assert.equal(screenName('/trips/:trip/bookings/:booking'), 'bookings-detail');
  assert.equal(screenName('/settings/ai'), 'settings-ai');
  assert.equal(screenName('/trips/:trip/expenses/:expense'), 'expenses-edit');
  assert.equal(screenName('/trips/:trip/itinerary/place/:place'), 'itinerary-place-details');
  assert.equal(screenName('/trips/:trip/expenses?edit=:expense'), 'expenses-edit');
  assert.equal(screenName('/trips/:trip/expenses?budget'), 'expenses-budget');
  assert.ok(isPublicScreen('/sign-in'));
  assert.ok(isPublicScreen('/reset-password/example-token'));
  assert.ok(!isPublicScreen('/settings/ai'));
});

test('passes when the change has no UI', () => {
  assert.deepEqual(checkScreenshots({ files: ['apps/api/src/index.ts'], body: '' }), []);
});

test('asks for web screenshots when the website changed', () => {
  const files = ['apps/web/src/pages/ExpensesPage.tsx'];
  assert.equal(checkScreenshots({ files, body: template('| | | | |') }).length, 1);
  assert.equal(checkScreenshots({ files, body: '' }).length, 1);
  assert.deepEqual(
    checkScreenshots({ files, body: template(`| expenses | ${img} | — | — |`) }),
    [],
  );
  assert.deepEqual(
    checkScreenshots({
      files,
      body: template('| | | | |').replace('<!-- pr-screenshots:start -->', 'Web: no change'),
    }),
    [],
  );
});

test('asks for app screenshots when the app changed, in the App column', () => {
  const files = ['apps/web/src/pages/ExpensesPage.tsx', 'apps/mobile/app/(app)/index.tsx'];
  // A web image doesn't stand in for the app; "App: no change" in the checklist doesn't count.
  assert.equal(
    checkScreenshots({ files, body: template(`| expenses | ${img} | ${img} | — |`) }).length,
    1,
  );
  assert.deepEqual(
    checkScreenshots({ files, body: template(`| expenses | ${img} | — | ${img} |`) }),
    [],
  );
  const dragged = '![Screenshot](https://github.com/user-attachments/assets/1234)';
  assert.deepEqual(
    checkScreenshots({ files, body: template(`| expenses | ${dragged} | | ${dragged} |`) }),
    [],
  );
});

test('"No UI change" covers both', () => {
  const files = ['apps/web/src/styles.css', 'apps/mobile/src/theme/tokens.ts'];
  assert.deepEqual(
    checkScreenshots({ files, body: '## Screenshots (UI changes)\n\nNo UI change (refactor).\n' }),
    [],
  );
});

test('maps app files to their screens', () => {
  assert.equal(
    appRoute('apps/mobile/app/(app)/trips/[id]/expenses/add.tsx'),
    '/trips/:trip/expenses/add',
  );
  assert.equal(
    appRoute('apps/mobile/app/(app)/trips/[id]/expenses/index.tsx'),
    '/trips/:trip/expenses',
  );
  assert.equal(appRoute('apps/mobile/app/(app)/index.tsx'), '/');
  assert.equal(
    appRoute('apps/mobile/app/(app)/trips/[id]/bookings/[bookingId].tsx'),
    '/trips/:trip/bookings/:booking',
  );
  assert.equal(
    appRoute('apps/mobile/app/(app)/trips/[id]/expenses/[expenseId].tsx'),
    '/trips/:trip/expenses/:expense',
  );
  assert.equal(
    appRoute('apps/mobile/app/(app)/trips/[id]/itinerary/place/[placeId].tsx'),
    '/trips/:trip/itinerary/place/:place',
  );
  assert.equal(
    appRoute('apps/mobile/app/(app)/trips/[id]/itinerary/index.tsx'),
    '/trips/:trip/itinerary',
  );
  assert.equal(appRoute('apps/mobile/app/sign-in.tsx'), '/sign-in');
  assert.equal(appRoute('apps/mobile/app/(app)/trips/[id]/_layout.tsx'), null);
  assert.equal(appRoute('apps/mobile/app/join/[token].tsx'), null);
  assert.equal(appRoute('apps/mobile/app/reset-password/[token].tsx'), '/reset-password/:reset');
  assert.equal(appRoute('apps/mobile/app/forgot-password.tsx'), '/forgot-password');
  assert.equal(screenName('/reset-password/:reset'), 'reset-password');
  assert.equal(screenName('/trips/:trip/expenses/add'), screenName('/trips/:trip/expenses?add'));
  assert.deepEqual(
    appScreens(
      ['apps/mobile/app/(app)/trips/[id]/expenses/add.tsx', 'apps/web/src/styles.css'],
      '',
    ),
    ['/trips/:trip/expenses/add'],
  );
  assert.deepEqual(appScreens(['apps/mobile/src/components/Button.tsx'], ''), MAIN_APP_SCREENS);
  assert.deepEqual(appScreens(['apps/mobile/app/(app)/trips/[id]/expenses/index.tsx'], ''), [
    '/trips/:trip/expenses',
    '/trips/:trip/expenses?stats=open',
    '/trips/:trip/expenses?tab=mine&stats=open',
  ]);
  assert.deepEqual(appScreens(['apps/mobile/src/components/expenses/SpendingStats.tsx'], ''), [
    '/trips/:trip/expenses',
    '/trips/:trip/expenses?stats=open',
    '/trips/:trip/expenses?tab=mine&stats=open',
  ]);
  assert.deepEqual(appScreens(['apps/mobile/src/components/expenses/MineList.tsx'], ''), [
    '/trips/:trip/expenses?tab=mine&stats=open',
  ]);
  assert.equal(
    screenName('/trips/:trip/expenses?tab=mine&stats=open'),
    'expenses-tab-mine-stats-open',
  );
  assert.deepEqual(appScreens([], 'Screens: /privacy\nApp screens: /trips/:trip/members'), [
    '/trips/:trip/members',
  ]);
  assert.deepEqual(screensFromBody('App screens: /trips/:trip/members'), []);
});

test('fills the demo ids into a route, or gives null when one is missing', () => {
  const ids = { trip: 't1', booking: 'b1', expense: 'e1' };
  assert.equal(fillRoute('/trips/:trip/expenses?edit=:expense', ids), '/trips/t1/expenses?edit=e1');
  assert.equal(fillRoute('/trips/:trip/bookings/:booking', ids), '/trips/t1/bookings/b1');
  assert.equal(
    fillRoute('/trips/:trip/itinerary/place/:place', { trip: 't1', place: 'p1' }),
    '/trips/t1/itinerary/place/p1',
  );
  assert.equal(fillRoute('/trips/:trip/itinerary/place/:place', { trip: 't1' }), null);
  assert.equal(
    fillRoute('/trips/:trip/itinerary?day=:day', { trip: 't1', day: 'd4' }),
    '/trips/t1/itinerary?day=d4',
  );
  assert.equal(screenName('/trips/:trip/itinerary?day=:day'), 'itinerary-day');
  assert.equal(fillRoute('/settings/ai', {}), '/settings/ai');
  assert.equal(fillRoute('/reset-password/:reset', { reset: 'tok' }), '/reset-password/tok');
  assert.equal(fillRoute('/reset-password/:reset', {}), null);
  assert.equal(fillRoute('/trips/:trip/expenses/:expense', { trip: 't1', expense: null }), null);
});

test('asks how the screenshots show the feature in use', () => {
  const files = ['apps/web/src/pages/TripOverviewPage.tsx'];
  const body = template(`| overview | ${img} | ${img} | — |`);
  assert.equal(checkDemoState({ files, body }).length, 1);
  // Setting up the state in the seed or a Maestro flow answers it.
  assert.deepEqual(checkDemoState({ files: [...files, 'apps/api/prisma/seed.ts'], body }), []);
  assert.deepEqual(
    checkDemoState({ files: [...files, 'apps/mobile/.maestro/budget.yaml'], body }),
    [],
  );
  // So does a Demo data line that says what shows it; a bare "no change" or a hidden one doesn't.
  const line = (text) => body.replace('<!-- pr-screenshots:start -->', text);
  assert.deepEqual(
    checkDemoState({ files, body: line('Demo data: the Lisbon trip already has a budget') }),
    [],
  );
  assert.deepEqual(
    checkDemoState({ files, body: line('- **Demo data:** seeded expenses show it') }),
    [],
  );
  assert.equal(checkDemoState({ files, body: line('Demo data: no change') }).length, 1);
  assert.equal(checkDemoState({ files, body: line('<!-- Demo data: a b c d -->') }).length, 1);
  // Nothing to show: no UI change, or every changed platform says "no change".
  assert.deepEqual(checkDemoState({ files: ['apps/api/src/index.ts'], body: '' }), []);
  assert.deepEqual(checkDemoState({ files, body: line('Web: no change') }), []);
  assert.deepEqual(checkDemoState({ files, body: line('No UI change') }), []);
});

test('hebrewRoute: a ?lang=he screen without the parameter, for the app', () => {
  assert.equal(hebrewRoute('/trips/:trip/members?lang=he'), '/trips/:trip/members');
  assert.equal(
    hebrewRoute('/trips/:trip/expenses?lang=he&stats=open'),
    '/trips/:trip/expenses?stats=open',
  );
  assert.equal(
    hebrewRoute('/trips/:trip/expenses?stats=open&lang=he'),
    '/trips/:trip/expenses?stats=open',
  );
  assert.equal(hebrewRoute('/?lang=he'), '/');
  assert.equal(hebrewRoute('/trips/:trip/members'), null);
});
