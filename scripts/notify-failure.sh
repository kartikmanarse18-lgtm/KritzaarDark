#!/usr/bin/env bash
# Usage: notify-failure.sh "<title>" "<details>"  -- keeps ONE open issue per failing automation (comments on repeats)
set -uo pipefail
TITLE="$1"; BODY="$2"
gh label create automation-failure --color B60205 --description "An automated workflow failed" --force >/dev/null 2>&1 || true
N=$(gh issue list --label automation-failure --state open --json number,title --jq "map(select(.title==\"$TITLE\"))|.[0].number // empty" 2>/dev/null)
if [ -n "$N" ]; then gh issue comment "$N" --body "$BODY" >/dev/null; else gh issue create --title "$TITLE" --label automation-failure --body "$BODY" >/dev/null; fi
