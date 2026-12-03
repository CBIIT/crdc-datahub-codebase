#!/usr/bin/env bash
# Dispatch a workflow in any repo, wait for the run to finish, fail if it fails.
# Usage: dispatch-and-wait.sh <owner/repo> <workflow-file> <ref|""> [key=value ...]
#   ref = "" -> use the target repo's default branch
# Requires: GH_TOKEN (PAT with Actions read/write on the target repo), gh CLI.
set -euo pipefail

REPO="$1"; WORKFLOW="$2"; REF="$3"; shift 3

REF_ARGS=(); LIST_ARGS=()
if [ -n "$REF" ]; then
  REF_ARGS=(--ref "$REF")
  LIST_ARGS=(--branch "$REF")
fi

FIELDS=()
for kv in "$@"; do FIELDS+=(-f "$kv"); done

START=$(date -u +%Y-%m-%dT%H:%M:%SZ)
echo "Dispatching $REPO/$WORKFLOW (ref: ${REF:-default}) at $START"
gh workflow run "$WORKFLOW" --repo "$REPO" "${REF_ARGS[@]}" "${FIELDS[@]}"

# The dispatch API returns no run id, so find the run created after START
RUN_ID=""
for _ in $(seq 1 30); do
  sleep 5
  RUN_ID=$(gh run list --repo "$REPO" --workflow "$WORKFLOW" --event workflow_dispatch "${LIST_ARGS[@]}" \
    --json databaseId,createdAt \
    --jq "[.[] | select(.createdAt >= \"$START\")] | sort_by(.createdAt) | .[0].databaseId // empty")
  [ -n "$RUN_ID" ] && break
done
[ -n "$RUN_ID" ] || { echo "::error::Could not find dispatched run for $WORKFLOW"; exit 1; }

URL="https://github.com/$REPO/actions/runs/$RUN_ID"
echo "Run: $URL"
echo "- [$REPO / $WORKFLOW]($URL)" >> "${GITHUB_STEP_SUMMARY:-/dev/null}"

gh run watch "$RUN_ID" --repo "$REPO" --interval 20 --exit-status
