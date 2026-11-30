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
2. In `apps/mobile`: `eas init` (links the project; set the printed id as `EAS_PROJECT_ID`, or let it write `extra.eas.projectId`).
3. Create a [Google Play Console](https://play.google.com/console) developer account (one-time US$25).

Builds run on Expo's servers:

```bash
eas build -p android --profile preview      # an APK you can install directly on a phone
eas build -p android --profile production   # an .aab for Google Play
eas submit -p android --profile production  # uploads it to Play's internal testing track
```

New personal Play accounts must run a **closed test with at least 12 testers for 14 days** before they can publish to everyone. Start that as soon as the first production build is in.

The package name is `app.nislope` (in `app.config.ts`). It can't be changed after the first upload to Play.
