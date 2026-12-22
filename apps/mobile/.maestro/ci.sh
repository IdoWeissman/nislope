#!/usr/bin/env bash
# Runs inside the Android emulator step of .github/workflows/mobile-e2e.yml: installs the release
# APK, then runs the smoke flow at the default font size and, unless LARGE_FONT=false, at the
# largest one the app allows (MAX_FONT_SCALE in src/lib/textScale.ts), where the flow checks only
# what a font size can break. The workflow skips the large
# run when only the API changed: the layout can't have. Then, when PR_FLOW names a flow, it takes the
# pull request's own screens with it. Screenshots and logs go to maestro-output/.
set -euo pipefail

ROOT=$(pwd)
APK="$ROOT/apps/mobile/android/app/build/outputs/apk/release/app-release.apk"
FLOW="$ROOT/apps/mobile/.maestro/smoke.yaml"
OUT="$ROOT/maestro-output"

adb install -r "$APK"

# Opens the app and lets it load, then closes it. Before each font run: the first launch after an
# install (Android compiling the app, the JS bundle loading cold), and the first after a font size
# change, are the slow ones, and inside the flow's first wait they now and then ran out the clock
# before the sign-in screen appeared (seen on the 1.6x run).
activity=$(adb shell cmd package resolve-activity --brief app.nislope | tail -1 | tr -d '\r')
warm_up() {
  adb shell am start -W -n "$activity" || true
  sleep 10
  adb shell am force-stop app.nislope
}

runs=("1x:1.0")
[ "${LARGE_FONT:-true}" = "false" ] || runs+=("large:1.6")

status=0
for run in "${runs[@]}"; do
  name=${run%%:*}
  scale=${run##*:}
  mkdir -p "$OUT/$name"
  adb shell settings put system font_scale "$scale"
  warm_up
  # Lets the Google Wallet listener read notifications, so the flow can turn capture and
  # auto-confirm on (Settings · Payments). Best effort: without it the flow skips that part.
  adb shell cmd notification allow_listener "app.nislope/app.nislope.walletlistener.WalletNotificationListener" || true
  # takeScreenshot writes to the working directory, so each run gets its own.
  (cd "$OUT/$name" && maestro test -e APP_ID=app.nislope -e FONT="$name" \
    --test-output-dir "$OUT/$name/report" --debug-output "$OUT/$name/debug" "$FLOW") || status=1
done

adb shell settings put system font_scale 1.0

# The pull request's own screens (scripts/pr-screenshots-app.mjs wrote the flow), at the default
# font size, for its Screenshots table. A screen that won't open doesn't fail the smoke test.
if [ -n "${PR_FLOW:-}" ] && [ -f "$PR_FLOW" ]; then
  mkdir -p "$OUT/pr"
  warm_up
  (cd "$OUT/pr" && maestro test -e APP_ID=app.nislope \
    --test-output-dir "$OUT/pr/report" --debug-output "$OUT/pr/debug" "$PR_FLOW") ||
    echo "Some of the PR's app screens couldn't be taken; see maestro-output/pr/."
fi

exit $status
