#!/usr/bin/env bash
# Dispatch a workflow in any repo, wait for the run to finish, fail if it fails.
# Usage: dispatch-and-wait.sh <owner/repo> <workflow-file> <ref|""> [key=value ...]
#   ref = "" -> use the target repo's default branch
# Requires: GH_TOKEN (token with Actions read/write on the target repo), gh CLI.
#
# Step outputs (when run inside GitHub Actions): run_id, run_url
#
# Env (optional):
#   POLL_INTERVAL     seconds between status checks          (default 20)
#   MAX_WAIT          give up waiting after this many seconds (default 14400 = 4h)
#   MAX_API_FAILURES  consecutive API errors tolerated        (default 15)
set -euo pipefail

REPO="$1"; WORKFLOW="$2"; REF="$3"; shift 3

POLL_INTERVAL="${POLL_INTERVAL:-20}"
MAX_WAIT="${MAX_WAIT:-14400}"
MAX_API_FAILURES="${MAX_API_FAILURES:-15}"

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

# The dispatch API returns no run id, so find the run created after START.
# Transient API errors are ignored and retried.
RUN_ID=""
for _ in $(seq 1 30); do
  sleep 5
  RUN_ID=$(gh run list --repo "$REPO" --workflow "$WORKFLOW" --event workflow_dispatch "${LIST_ARGS[@]}" \
    --json databaseId,createdAt \
    --jq "[.[] | select(.createdAt >= \"$START\")] | sort_by(.createdAt) | .[0].databaseId // empty" \
    2>/dev/null || true)
  [ -n "$RUN_ID" ] && break
done
[ -n "$RUN_ID" ] || { echo "::error::Could not find dispatched run for $WORKFLOW"; exit 1; }

URL="https://github.com/$REPO/actions/runs/$RUN_ID"
echo "Run: $URL"
echo "- [$REPO / $WORKFLOW]($URL)" >> "${GITHUB_STEP_SUMMARY:-/dev/null}"

# Expose the run id as a step output. Written before waiting, so later
# `if: always()` steps can still use it when the dispatched run fails.
{
  echo "run_id=$RUN_ID"
  echo "run_url=$URL"
} >> "${GITHUB_OUTPUT:-/dev/null}"

# Poll the run status ourselves (instead of `gh run watch`) so that a
# temporary GitHub API error (502, 503, timeout) doesn't fail the pipeline.
ELAPSED=0; API_FAILURES=0; LAST=""
while true; do
  if OUT=$(gh run view "$RUN_ID" --repo "$REPO" --json status,conclusion \
           --jq '.status + " " + (.conclusion // "")' 2>&1); then
    API_FAILURES=0
    STATUS="${OUT%% *}"
    CONCLUSION="${OUT#* }"

    if [ "$OUT" != "$LAST" ]; then
      echo "[$(date -u +%H:%M:%S)] status=$STATUS conclusion=${CONCLUSION:-n/a}"
      LAST="$OUT"
    fi

    if [ "$STATUS" = "completed" ]; then
      if [ "$CONCLUSION" = "success" ]; then
        echo "Run succeeded: $URL"
        exit 0
      fi
      echo "::error::$WORKFLOW finished with conclusion '$CONCLUSION' - $URL"
      exit 1
    fi
  else
    API_FAILURES=$((API_FAILURES + 1))
    echo "::warning::GitHub API error ($API_FAILURES/$MAX_API_FAILURES), will retry: $OUT"
    if [ "$API_FAILURES" -ge "$MAX_API_FAILURES" ]; then
      echo "::error::Too many consecutive API errors while waiting for $URL"
      exit 1
    fi
  fi

  if [ "$ELAPSED" -ge "$MAX_WAIT" ]; then
    echo "::error::Timed out after ${MAX_WAIT}s waiting for $URL"
    exit 1
  fi
  sleep "$POLL_INTERVAL"
  ELAPSED=$((ELAPSED + POLL_INTERVAL))
done
