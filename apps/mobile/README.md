# Nislope mobile

The Nislope phone app: Expo SDK 58, React Native, Expo Router and Apollo Client 4, against the same GraphQL API as the web app. Android first, iOS later.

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

`createMobileSession` returns a 60-day session token (no cookie). It's kept in the Android Keystore through `expo-secure-store` and sent as `Authorization: Bearer <token>` on every request, and as `connectionParams.authorization` on the live-updates WebSocket. Changing your password signs every phone out.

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
eas build -p android --profile development  # "Nislope Dev" dev client (app.nislope.dev), loads JS from your PC
eas build -p android --profile preview      # an APK you can install directly on a phone
eas build -p android --profile production   # an .aab for Google Play
eas submit -p android --profile production  # uploads it to Play's internal testing track
```

New personal Play accounts must run a **closed test with at least 12 testers for 14 days** before they can publish to everyone. Start that as soon as the first production build is in.

The package name is `app.nislope` (in `app.config.ts`). It can't be changed after the first upload to Play. Development and preview builds set `APP_VARIANT=development` and are `app.nislope.dev` ("Nislope Dev"), so they install next to the Play app.

## Dev build

The `development` profile is a dev client: an installable "Nislope Dev" that loads the JavaScript from `pnpm mobile` on your computer, like Expo Go, but with this app's own native setup (your Maps key, and native modules Expo Go lacks). Rebuild it only after native changes (a new native library, `app.config.ts` plugins); code changes reload live.

1. `eas build -p android --profile development`, then install the APK from the link or QR code.
2. Start the API, set `EXPO_PUBLIC_API_URL` (the table above) and run `pnpm mobile -- --clear`.
3. Open Nislope Dev and pick the server from the list, or scan the QR code. With `expo-dev-client` installed, `expo start` targets the dev build; press `s` to switch to Expo Go.

The Maps key comes from `GOOGLE_MAPS_ANDROID_API_KEY`: the development key (restricted to `app.nislope.dev` and the dev keystore's SHA-1) in the EAS `development` and `preview` environments, the production key in `production` only. Never commit either.
