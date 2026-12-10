#!/usr/bin/env bash
# Runs inside the Android emulator step of .github/workflows/mobile-e2e.yml: installs the release
# APK, then runs the smoke flow at the default font size and, unless LARGE_FONT=false, at the
# largest one the app allows (MAX_FONT_SCALE in src/lib/textScale.ts). The workflow skips the large
# run when only the API changed: the layout can't have. Screenshots and logs go to maestro-output/.
set -euo pipefail

ROOT=$(pwd)
APK="$ROOT/apps/mobile/android/app/build/outputs/apk/release/app-release.apk"
FLOW="$ROOT/apps/mobile/.maestro/smoke.yaml"
OUT="$ROOT/maestro-output"

adb install -r "$APK"

runs=("1x:1.0")
[ "${LARGE_FONT:-true}" = "false" ] || runs+=("large:1.6")

status=0
for run in "${runs[@]}"; do
  name=${run%%:*}
  scale=${run##*:}
  mkdir -p "$OUT/$name"
  adb shell settings put system font_scale "$scale"
  # takeScreenshot writes to the working directory, so each run gets its own.
  (cd "$OUT/$name" && maestro test -e APP_ID=app.nislope -e FONT="$name" \
    --test-output-dir "$OUT/$name/report" --debug-output "$OUT/$name/debug" "$FLOW") || status=1
done

adb shell settings put system font_scale 1.0
exit $status
