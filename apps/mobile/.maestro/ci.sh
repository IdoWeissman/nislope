#!/usr/bin/env bash
# Runs inside the Android emulator step of .github/workflows/mobile-e2e.yml: installs the release
# APK, then runs the smoke flow at the default font size and at the largest one the app allows
# (MAX_FONT_SCALE in src/lib/textScale.ts). Screenshots and Maestro's logs go to maestro-output/.
set -euo pipefail

ROOT=$(pwd)
APK="$ROOT/apps/mobile/android/app/build/outputs/apk/release/app-release.apk"
FLOW="$ROOT/apps/mobile/.maestro/smoke.yaml"
OUT="$ROOT/maestro-output"

adb install -r "$APK"

status=0
for run in "1x:1.0" "large:1.6"; do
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
