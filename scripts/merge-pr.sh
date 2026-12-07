#!/usr/bin/env bash
# Usage: merge-pr.sh <branch>
# Squash-merges the bot's PR once its checks passed in the same job, then deletes the branch.
# Never fails the run: if merging is impossible it explains why in the job summary and leaves the PR open.
set -uo pipefail
BR="$1"; SUMMARY="${GITHUB_STEP_SUMMARY:-/dev/null}"
if gh pr merge "$BR" --squash >/tmp/merge.out 2>&1; then
  cat /tmp/merge.out; git push origin --delete "$BR" >/dev/null 2>&1 || true
  echo "### Merged automatically (${BR})" >> "$SUMMARY"; exit 0
fi
cat /tmp/merge.out
if gh pr merge "$BR" --squash --auto >/tmp/merge2.out 2>&1; then
  cat /tmp/merge2.out; echo "### Auto-merge enabled for ${BR}; it will merge when required checks pass." >> "$SUMMARY"; exit 0
fi
cat /tmp/merge2.out
{ echo "### Could not merge ${BR} automatically"; echo; echo '```'; cat /tmp/merge.out; echo '```'; echo; echo "Merge it by hand from the Pull requests tab. If it says 'merge conflict', close it and re-run the workflow."; } >> "$SUMMARY"
echo "::warning::Could not auto-merge ${BR}. See the job summary."
exit 0
