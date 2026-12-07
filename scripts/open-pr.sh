#!/usr/bin/env bash
# Usage: open-pr.sh <branch> <title> <body-file> [label]
# Creates or updates a pull request. If the repo forbids Actions from creating PRs, it does NOT fail the run:
# it writes the one-click compare link and the exact setting to change into the job summary instead.
set -uo pipefail
BR="$1"; TITLE="$2"; BODY="$3"; LABEL="${4:-}"
BASE="${DEFAULT_BRANCH:-main}"
SUMMARY="${GITHUB_STEP_SUMMARY:-/dev/null}"
if [ -n "$LABEL" ]; then gh label create "$LABEL" --color 722F35 --description "Unverified draft awaiting human review" --force >/dev/null 2>&1 || true; fi
if gh pr view "$BR" >/dev/null 2>&1; then
  gh pr edit "$BR" --body-file "$BODY" && echo "Updated existing PR for $BR" && exit 0
fi
ARGS=(--base "$BASE" --head "$BR" --title "$TITLE" --body-file "$BODY"); [ -n "$LABEL" ] && ARGS+=(--label "$LABEL")
if OUT=$(gh pr create "${ARGS[@]}" 2>&1); then echo "$OUT"; exit 0; fi
echo "$OUT"
{
  echo "### Branch pushed, but the pull request could not be opened"
  echo
  echo "Open it yourself: https://github.com/${GITHUB_REPOSITORY}/compare/${BASE}...${BR}?expand=1"
  echo
  echo "To let this workflow open PRs automatically: **Settings → Actions → General → Workflow permissions →** choose *Read and write* and tick *Allow GitHub Actions to create and approve pull requests*."
} >> "$SUMMARY"
echo "::warning::Branch $BR was pushed but the PR could not be created. See the job summary for the fix."
exit 0
