#!/usr/bin/env bash
# Shows the smoke test's screenshots on the pull request (.github/workflows/mobile-e2e.yml).
# GitHub can't attach images to a comment from a workflow, so the screenshots go to the
# ci-screenshots branch (one folder per PR, replaced on every run, shrunk to 540px wide), and one
# comment on the PR, found by its marker, is kept up to date with a table of the 1× ones and, folded
# under it (open when that run failed), the 1.6× ones.
#
# Needs: GH_TOKEN, REPO, PR, OUTCOME (the smoke step's outcome), RUN_URL, ARTIFACT_URL, and
# LARGE_FONT=false when the workflow skipped the 1.6× run.
set -euo pipefail

BRANCH=ci-screenshots
MARKER='<!-- mobile-smoke-screenshots -->'
DIR="pr-$PR"
OUT="$GITHUB_WORKSPACE/maestro-output"
# "failure" is Maestro's own screenshot of the screen at the step that failed (only when one did).
SCREENS=(sign-in update-available trips expenses-wallet-offer-group expenses-wallet-offer settings settings-payments payment-confirmation payment-auto-confirmed overview itinerary place-details itinerary-plan itinerary-plan-edit itinerary-plan-day itinerary-plan-time sheet-keyboard itinerary-my-day itinerary-directions bookings calendar-reminders proposals expenses expenses-stats expenses-stats-day expense-form expense-added expense-search expense-category expenses-to-review expenses-to-review-shared expenses-mine expenses-mine-stats expenses-mine-stats-day expenses-auto-confirmed expense-personal language-sheet trips-he settings-he overview-he expenses-he itinerary-he bookings-he calendar-reminders-he proposals-he members-he failure)
NAMES=("Sign in" "Update available" "Your trips" "Expenses · Google Wallet offer on Group" "Expenses · Google Wallet offer" "Settings" "Settings · Payments" "Payment confirmation" "Auto-confirmed payment" "Overview" "Itinerary" "Place details" "Opened plan" "Edit plan" "Edit plan · Day list" "Edit plan · Time list" "Sheet with the keyboard up" "Itinerary · My plans" "Itinerary · Directions for the day" "Bookings" "Calendar and reminders" "Proposals" "Expenses" "Spending stats" "Spending by day" "New expense form" "Expense added" "Expense search" "Expense category" "Expenses · To review" "Expenses · Filed as Shared" "Expenses · Mine" "Spending stats · Mine" "Spending by day · Mine" "Expenses · Auto-confirmed" "Personal expense form" "Language sheet" "Your trips · Hebrew" "Settings · Hebrew" "Overview · Hebrew" "Expenses · Hebrew" "Itinerary · Hebrew" "Bookings · Hebrew" "Calendar and reminders · Hebrew" "Proposals · Hebrew" "Members · Hebrew" "❌ Where it failed")
FONTS=(1x large)

git config --global user.name "github-actions[bot]"
git config --global user.email "41898282+github-actions[bot]@users.noreply.github.com"

work=$(mktemp -d)
if git fetch -q --depth 1 origin "$BRANCH" 2>/dev/null; then
  git worktree add -q --detach "$work" FETCH_HEAD
else
  git worktree add -q --detach "$work"
  git -C "$work" checkout -q --orphan "$BRANCH"
  git -C "$work" rm -rqf .
  printf '# CI screenshots\n\nWritten by the Mobile smoke test workflow: one folder per pull request, replaced on every run. Nothing here is code.\n' > "$work/README.md"
fi

rm -rf "${work:?}/$DIR"
mkdir -p "$work/$DIR"
for font in "${FONTS[@]}"; do
  # No folder when the workflow skipped that run (LARGE_FONT=false): find would fail, and with
  # pipefail the script would stop here without a word.
  [ -d "$OUT/$font" ] || continue
  for screen in "${SCREENS[@]}"; do
    if [ "$screen" = failure ]; then
      src=$(find "$OUT/$font" \( -name '*❌*.png' -o -name '*failed*.png' \) 2>/dev/null | head -1)
    else
      src=$(find "$OUT/$font" -name "$screen-$font.png" 2>/dev/null | head -1)
    fi
    [ -n "$src" ] || continue
    # Full-size emulator screenshots are ~1080px; 540px is plenty to review and keeps the branch small.
    if command -v convert > /dev/null; then
      convert "$src" -resize 540x "$work/$DIR/$screen-$font.png"
    else
      cp "$src" "$work/$DIR/$screen-$font.png"
    fi
  done
done

sha=""
if [ -n "$(ls -A "$work/$DIR")" ]; then
  git -C "$work" add -A
  git -C "$work" commit -qm "Screenshots for #$PR (run ${RUN_URL##*/})"
  for attempt in 1 2 3; do
    if git -C "$work" push -q origin "HEAD:refs/heads/$BRANCH"; then break; fi
    # Another PR's run pushed first: replay this commit on top of it (different folders).
    git -C "$work" fetch -q origin "$BRANCH"
    git -C "$work" rebase -q FETCH_HEAD
    [ "$attempt" = 3 ] && { echo "Could not push the screenshots"; exit 1; }
  done
  sha=$(git -C "$work" rev-parse HEAD)
fi

# A "Screen | <size>" table of the screenshots one font run took, in SCREENS order.
table() {
  local font=$1 label=$2 i file
  echo "| Screen | $label |"
  echo "|---|---|"
  for i in "${!SCREENS[@]}"; do
    file="$DIR/${SCREENS[$i]}-$font.png"
    [ -f "$work/$file" ] || continue
    echo "| ${NAMES[$i]} | <img src=\"https://raw.githubusercontent.com/$REPO/$sha/$file\" width=\"240\" alt=\"${NAMES[$i]} at $label\"> |"
  done
}

if [ "$OUTCOME" = "success" ]; then status="passed ✅"; else status="failed ❌"; fi
body=$(mktemp)
{
  echo "$MARKER"
  echo "### 📱 Mobile smoke test $status"
  echo
  if [ "${LARGE_FONT:-true}" = "false" ]; then
    sizes="at the default font size (the 1.6× run is skipped: only the API changed)"
  else
    sizes="at the default font size and at 1.6× (the largest the app allows)"
  fi
  echo "Release build on an Android 14 emulator, signed in with the demo account, $sizes. [Run log]($RUN_URL) · [all screenshots and logs]($ARTIFACT_URL)"
  echo
  if [ -z "$sha" ]; then
    echo "No screenshots: the run stopped before the app opened. See the run log."
  else
    table 1x "1×"
    if ls "$work/$DIR"/*-large.png > /dev/null 2>&1; then
      # The 1.6× run is a layout check: its screenshots are folded away unless it failed.
      open=""
      [ -f "$work/$DIR/failure-large.png" ] && open=" open"
      echo
      echo "<details$open><summary>1.6× screenshots (the largest font size the app allows)</summary>"
      echo
      table large "1.6×"
      echo
      echo "</details>"
    fi
  fi
} > "$body"

existing=$(gh api "repos/$REPO/issues/$PR/comments" --paginate \
  -q ".[] | select(.body | startswith(\"$MARKER\")) | .id" | head -1)
if [ -n "$existing" ]; then
  gh api -X PATCH "repos/$REPO/issues/comments/$existing" -F body=@"$body" > /dev/null
else
  gh api "repos/$REPO/issues/$PR/comments" -F body=@"$body" > /dev/null
fi
git worktree remove --force "$work"
