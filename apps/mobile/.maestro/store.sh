#!/usr/bin/env bash
# Temporary: runs store.yaml on the emulator with a clean status bar.
set -uo pipefail
adb install -r apps/mobile/android/app/build/outputs/apk/release/app-release.apk
adb shell wm size; adb shell wm density
adb shell settings put system font_scale 1.0
adb shell settings put global sysui_demo_allowed 1
demo() { adb shell am broadcast -a com.android.systemui.demo -e command "$@" > /dev/null; }
demo enter
demo clock -e hhmm "$(TZ=$STORE_TZ date +%H%M)"
demo battery -e level 100 -e plugged false
demo network -e wifi show -e level 4 -e fully true
demo network -e mobile show -e datatype none -e level 4 -e fully true
demo notifications -e visible false
activity=$(adb shell cmd package resolve-activity --brief app.nislope | tail -1 | tr -d '\r')
adb shell am start -W -n "$activity"; sleep 15; adb shell am force-stop app.nislope
mkdir -p maestro-output; cd maestro-output
maestro test -e APP_ID=app.nislope -e LANG_CODE="$LANG_CODE" -e TRIP="$TRIP" -e LUNCH="$LUNCH" \
  --test-output-dir "$PWD/report" --debug-output "$PWD/debug" ../apps/mobile/.maestro/store.yaml
status=$?
adb exec-out screencap -p > last-screen.png
exit $status
