# Ogdan mobile

The Ogdan phone app: Expo SDK 58, React Native, Expo Router and Apollo Client 4, against the same GraphQL API as the web app. Android first, iOS later.

## Run it

```bash
pnpm install && pnpm generate          # from the repo root: deps + GraphQL types
pnpm mobile                            # Expo dev server; open it in Expo Go or an emulator
```

The app talks to production unless you set `EXPO_PUBLIC_API_URL`:

| Where the app runs  | `EXPO_PUBLIC_API_URL`                        |
| ------------------- | -------------------------------------------- |
| Android emulator    | `http://10.0.2.2:4000` (your machine)        |
| Phone on your Wi-Fi | `http://<your computer's LAN IP>:4000`       |
| Anything else       | unset → `https://tripwise-v289.onrender.com` |

Sign in with your account or **Explore with the demo account**.

## How it signs in

`createMobileSession` (sign in) and `createMobileAccount` (create account) return a 60-day session token (no cookie). It's kept in the Android Keystore through `expo-secure-store` and sent as `Authorization: Bearer <token>` on every request, and as `connectionParams.authorization` on the live-updates WebSocket. Changing your password signs every phone out.

**Continue with Google** (Android builds only; not in Expo Go, the web preview or iOS yet) uses Google's native account chooser (`@react-native-google-signin/google-signin`). The app asks the API for its Google web client ID (`authConfig.googleClientId`), Google issues an ID token for that client, and `createMobileSessionWithGoogle` checks it and returns the same session token. The button is hidden while the API has Google sign-in off.

### Sign in with Google: Android OAuth clients

Google only answers an app whose package name and signing-key SHA-1 are registered as an **Android** OAuth client in the **same Google Cloud project** as the web client the API uses (`GOOGLE_OAUTH_CLIENT_ID`). Otherwise the app shows "Google sign-in isn't set up for this version of the app" (Google's `DEVELOPER_ERROR`). Nothing goes into the app or EAS: Google Cloud → **Clients** → **Create client** → **Android**, with:

| Build                                      | Package           | SHA-1 from                                                            | Project (the API it talks to) |
| ------------------------------------------ | ----------------- | --------------------------------------------------------------------- | ----------------------------- |
| `development` (dev client, your local API) | `app.nislope.dev` | `eas credentials -p android` → development keystore                   | development                   |
| `preview` (production API)                 | `app.nislope.dev` | the same keystore as `development`                                    | production                    |
| `production` (Google Play)                 | `app.nislope`     | Play Console → Test and release → App integrity → **App signing key** | production                    |

A package and SHA-1 pair can be registered in only one project, so `development` and `preview` (same package, same key) can't both have Google: register `app.nislope.dev` in the project you test against. Run `eas` from `apps/mobile`.

## Code map

```
app/                 Expo Router screens (file = route)
  sign-in.tsx
  (app)/index.tsx    Your trips
  (app)/trips/[id]/  the trip shell (_layout.tsx) and its five tabs
src/theme/tokens.ts  design tokens — tokens.test.ts checks them against apps/web/src/styles.css
src/components/      Text, Button, TextField, Segmented, States, TabBar, …
src/lib/             Apollo client, auth, session storage, shared web helpers
```

Formatting and booking rules (`formatMoney`, `agendaStates`, `leaveBy`, …) are imported from `apps/web/src/lib`, so both apps say things the same way.

## Build and publish (Android)

One-time setup:

1. Create a free account at [expo.dev](https://expo.dev), then `npm i -g eas-cli` and `eas login`.
2. Done: the app is linked to the EAS project `@ido2809/nislope` (`extra.eas.projectId` in `app.config.ts`). Always run `eas` from `apps/mobile`; run in the repo root it writes a stray `eas.json` and `app.json` there.
3. Create a [Google Play Console](https://play.google.com/console) developer account (one-time US$25).

Builds run on Expo's servers. EAS runs `eas-build-post-install` (codegen) first, because `src/gql` is generated and gitignored.

```bash
eas build -p android --profile development  # "Ogdan Dev" dev client (app.nislope.dev), loads JS from your PC
eas build -p android --profile preview      # an APK you can install directly on a phone
eas build -p android --profile production   # an .aab for Google Play
eas submit -p android --profile production  # uploads it to Play's internal testing track
```

Each store release raises `version` in `app.config.ts` and `package.json` (the build number is counted up by EAS) and gets its Play "What's new" text in `store/release-notes/<version>.txt`: English in `<en-US>` and Hebrew in `<iw-IL>` (Google Play's code for Hebrew), at most 500 characters each, pasted as is with the tags into the release in Play Console, since `eas submit` doesn't send it. If the store listing has no Hebrew yet, paste only the `<en-US>` part.

New personal Play accounts must run a **closed test with at least 12 testers for 14 days** before they can publish to everyone. Start that as soon as the first production build is in.

The package name is `app.nislope` (in `app.config.ts`). It can't be changed after the first upload to Play. Development and preview builds set `APP_VARIANT=development` and are `app.nislope.dev` ("Ogdan Dev"), so they install next to the Play app.

## Updates

A phone gets a newer Ogdan in two ways.

**Over the air (EAS Update), for JavaScript-only changes.** Store builds check Expo's update server at launch. They check again when the app comes back to the foreground, at most once every 30 minutes (`src/lib/otaRefresh.ts`). A new update downloads in the background and runs the next time the app is opened after being closed. Closing it doesn't always end it: Android keeps Ogdan running while it may read Google Wallet's notifications, so opening it again restarts the JavaScript when an update is waiting (`src/lib/startUpdate.ts`). The app never reloads while someone is using it. Each build profile has its channel in `eas.json`: `production`, `preview` and `development`. EAS creates a channel the first time a build uses it.

The **App update** workflow (`.github/workflows/mobile-update.yml`) publishes updates. It runs after a merge to `main` that changes app code, which is anything under `apps/mobile` except tests, `.maestro/`, `store/` and READMEs. Once **CI** and the **Mobile smoke test** have both passed on that commit, it publishes to the production channel for every phone, with the PR title as the message. If the merge also changed the API, the workflow first waits until Render serves that commit or a later one, which `/health` reports as `commit`. The run summary says why the workflow published or skipped. The workflow needs an `EXPO_TOKEN` repository secret, made at expo.dev under Account settings, Access tokens. Without the secret, every run skips. To publish by hand, log in with `eas login` and run this from `apps/mobile`:

```bash
pnpm update:production -- --message "Fix the expense total on Overview"
```

An update reaches only builds with the same **fingerprint**, set by `runtimeVersion: { policy: 'fingerprint' }`. The fingerprint is a hash of the native setup, so a phone never loads code that needs native code it doesn't have. These changes alter the fingerprint and need a store build:

- adding or upgrading a native package or Expo module
- upgrading the Expo SDK or React Native
- changing `app.config.ts` settings that are built into the app, such as permissions, the icon, the splash screen or plugins

When no production build has the new fingerprint, the workflow skips, and phones get the change with the next store release. `pnpm fingerprint:print` prints the current fingerprint. `fingerprint.config.js` leaves the Google Maps key out of the fingerprint, because only EAS builds have the key.

To undo a bad update, run `eas update:rollback`, or `eas update:republish` with the previous group. Phones go back on their next launch. Expo rolls back an update that crashes at launch on that phone by itself. Builds made before expo-updates was added, 0.4.0 and earlier, never receive updates.

**From the store, for new versions.** Apps after 0.6.0 ask Google Play on the phone, at launch and each time the app comes back to the foreground, whether it has a newer build for them (`modules/play-updates`, `src/lib/playUpdates.ts`). There is nothing to set after a release. During a staged rollout, only phones that can already get the release are told. Play can take a while to notice a new release.

- When there is one, the app opens with a dialog, "A new version of Ogdan is available", with **Update** (opens Google Play) and **Not now**. Not now hides it until there is a newer build still.
- The dialog lists three lines of `store/release-notes/<version>.txt` under What's new, in the app's language, which the API reads from the deployed repository. Play gives a build number and no version name, so the app shows the notes of the first release after its own. Write the release notes before you release.
- Builds that Google Play didn't install (Ogdan Dev, a sideloaded APK) get no answer from Play, so only the server's announcement below reaches them.
- Apps up to 0.6.0 don't ask Play. They read the API's `appVersions` (`src/lib/appUpdate.ts`): once a release is live, set `APP_LATEST_VERSION` on Render to it, for example `0.7.0`, and they show the same dialog. Later apps follow it too, so it still works as a manual announcement. You can stop setting it once few phones run 0.6.0 or older.
- To check it for real, put a build with a higher version code on the internal testing track, and open the app on a phone that installed the previous one from Play.
- Raise `APP_MIN_VERSION` only when the API removes or changes something older apps use. Keep schema changes additive, with new fields and arguments and the old ones still working, so that stays rare. Apps below the minimum show **Update Ogdan to continue** with **Update on Google Play** instead of the app.
- The prompt is Android only for now, because there is no App Store listing. iPhones show no dialog, and their blocking screen offers only **Check again**.
- With both variables empty, apps up to 0.6.0 are never asked to update. Play's auto-update still updates many phones without them.

## Dev build

The `development` profile is a dev client: an installable "Ogdan Dev" that loads the JavaScript from `pnpm mobile` on your computer, like Expo Go, but with this app's own native setup (your Maps key, and native modules Expo Go lacks). Rebuild it only after native changes (a new native library, `app.config.ts` plugins); code changes reload live.

1. `eas build -p android --profile development`, then install the APK from the link or QR code.
2. Start the API, set `EXPO_PUBLIC_API_URL` (the table above) and run `pnpm mobile -- --clear`.
3. Open Ogdan Dev and pick the server from the list, or scan the QR code. With `expo-dev-client` installed, `expo start` targets the dev build; press `s` to switch to Expo Go.

Captured payments (Settings · Payments, Android) need `modules/wallet-listener`, a local Expo module in Kotlin: a notification listener that passes Google Wallet's notifications to the headless capture task, with the services and the `WAKE_LOCK` permission in its own `AndroidManifest.xml` (merged into the app's by the Android build). Expo Go, the web preview and iPhones don't have it, so Settings shows no Payments section there. Changing it is a native change: rebuild the dev client (and it changes the fingerprint, so updates need a store build). It can't be built without the Android SDK; the Mobile smoke test builds it on every pull request.

The Maps key comes from `GOOGLE_MAPS_ANDROID_API_KEY`: the development key (restricted to `app.nislope.dev` and the dev keystore's SHA-1) in the EAS `development` and `preview` environments, the production key in `production` only. Never commit either.

## Invite links

An owner's invite link (`https://<web address>/join/<token>`) opens the app's Join screen (`app/join/[token].tsx`) instead of the browser when the app is installed. Signed out, it offers **Sign in to join** and comes back after sign-in.

This uses Android App Links. The app declares the link (`intentFilters` in `app.config.ts`, for the https host of `EXPO_PUBLIC_WEB_URL` / `EXPO_PUBLIC_API_URL`), and the site vouches for the app at `/.well-known/assetlinks.json` (`apps/api/src/assetLinks.ts`). Android checks that file when the app is installed or updated. A build whose signing key isn't listed still installs, but its links open in the browser. To add a key, put its SHA-256 there and deploy the API:

| Build                | Package           | SHA-256 from                                                             |
| -------------------- | ----------------- | ------------------------------------------------------------------------ |
| Play (production)    | `app.nislope`     | Play Console → App integrity → App signing → App signing key certificate |
| development, preview | `app.nislope.dev` | expo.dev → Ogdan → Credentials → Android → `app.nislope.dev`             |

To open the screen without a verified link: `adb shell am start -a android.intent.action.VIEW -d "ogdan://join/<token>"`. To see whether Android verified the link: `adb shell pm get-app-links app.nislope`.

## Tests on pull requests

| Check                                                                               | Where                                | What it catches                                                                                                                           |
| ----------------------------------------------------------------------------------- | ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Unit tests (`*.test.ts`, Vitest)                                                    | `pnpm test` in CI                    | helpers in `src/lib`, tokens drifting from `styles.css`                                                                                   |
| Screen tests (`src/__tests__/*.test.tsx`, jest-expo + React Native Testing Library) | `pnpm test` in CI                    | a screen's loading, empty, error and loaded states broken                                                                                 |
| `pnpm --filter @ogdan/mobile check:expo` (expo-doctor)                              | CI, `expo-doctor` job (not required) | packages that don't match the Expo SDK, config errors, duplicate native modules                                                           |
| Smoke test on an emulator (below)                                                   | Mobile smoke test                    | a release build that doesn't open, a screen that doesn't load, a tab bar or main button pushed off screen, an expense that can't be saved |

Screen tests render one screen at a time with mocked GraphQL responses (`src/__tests__/render.tsx` has the helpers and a sample trip; `setup.tsx` stubs navigation, the session and the map). They import each screen's query from the screen itself (`export const TripExpensesDocument = …`), so a changed query changes the test's types too. A new screen gets a test file with the same four states.

## Smoke test (CI)

`.github/workflows/mobile-e2e.yml` starts on every pull request, so its **Mobile smoke test** result can be a required check. The emulator only runs when `apps/mobile`, `apps/api`, the lockfile or the workflow changed (otherwise the result passes in seconds), and the 1.6× font run only when the app itself changed: an API-only change can't move the layout. It also runs on `main` after merges that touch those paths (keeping the Gradle cache warm) and by hand (Actions → Mobile smoke test → Run workflow). It:

1. starts Postgres with the seed data and the API on the runner,
2. builds a **release** APK (shrunk by R8, like the Play build) with `E2E=1` and `EXPO_PUBLIC_API_URL=http://10.0.2.2:4000` (the emulator's address for the runner; `E2E=1` allows plain HTTP, store builds never set it),
3. runs [`.maestro/smoke.yaml`](.maestro/smoke.yaml) on an Android 14 emulator at the default font size and at 1.6× (`MAX_FONT_SCALE`): sign in with the demo account, open "Lisbon with the crew", check that Overview, Itinerary, Bookings, Proposals and Expenses load without an error with their main button and the whole tab bar on screen ([`.maestro/tab-bar.yaml`](.maestro/tab-bar.yaml)), then add an expense and find it in the list. On Settings it turns on "Add payments from Google Wallet" and taps **Simulate a payment**; on the trip's Mine tab the payment waits in To review and is filed as **Shared** from there (at 1x it also turns auto-confirm on and simulates another, which is filed straight away). Before each run `ci.sh` grants the Wallet listener notification access (`adb shell cmd notification allow_listener …`), so capture and auto-confirm can be fully on.

It fails when the release build doesn't open, a screen doesn't load, a tab or main button is pushed off screen, or the expense can't be saved. Cut-off or overlapping text doesn't fail it: on a pull request it keeps one comment up to date with every screen at both font sizes side by side, so look at the 1.6× column when a change touches layout. The images live on the `ci-screenshots` branch (one folder per PR, replaced on every run; `.maestro/comment.sh`). Maestro's logs, the full-size screenshots and the API log are in the run's **mobile-smoke-N** artifact. A run takes about 13 minutes from scratch. Two caches cut that down: Gradle's build cache (written by runs on `main`, read by pull requests), so a PR that only changes JavaScript reuses the compiled native modules, and a saved emulator snapshot, so the emulator doesn't cold-boot. A PR that changes native parts (a new native library, `app.config.ts`) still builds everything.

On a pull request it then takes the PR's own screens: `scripts/pr-screenshots-app.mjs` writes a flow that opens each changed screen by its link (plus any in an `App screens: /route` line of the description), and the images go into the description's Screenshots table next to the web ones (see `docs/design-rules.md` §3).

To run the flow on your own phone or emulator, install [Maestro](https://docs.maestro.dev), install a build, and:

```bash
maestro test -e APP_ID=app.nislope.dev -e FONT=1x apps/mobile/.maestro/smoke.yaml
```

The flow taps the tabs by `testID` (`tab-overview`, `tab-itinerary`, …, set in `TabBar.tsx`), the expense form's fields by `expense-amount` and `expense-description`, Settings' `wallet-capture`, `wallet-capture-continue`, `auto-confirm` and `simulate-payment`, Mine's Google Wallet offer's `capture-offer-not-now`, and To review's `to-review-shared` and `to-review-add-anyway`. Keep the texts it waits for ("Welcome back", "Explore with the demo account", "Waiting on the group", "Add plan", "Add booking", "Ideas need … votes", "Your balance", "Add expense", "Save expense", "Captured €23.40 at Café Roma", "Personal, Shared, or Not a trip expense?", "Added €23.40 at Café Roma as Personal", "Mine · 1", "To review", "Looks like you already added this", "Added Café Roma as Shared.", "Add Google Wallet payments here automatically", "Mine") in step when you change those screens.
