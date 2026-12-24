#!/usr/bin/env bash
# Whether a release may be deployed: its commit is on main, and CI passed for
# it there (DECISIONS 300). Run by the Images workflow for a published release,
# before anything is built; when it fails, no image is published, so the
# server never deploys the release.
#
#   GH_TOKEN=... GITHUB_REPOSITORY=owner/repo GITHUB_SHA=<commit> \
#     .github/scripts/release-gate.sh
#
# CI is usually still running when a release is published straight after a
# merge, so this waits for it: up to GATE_WAIT_SECONDS, asking every
# GATE_INTERVAL_SECONDS.
set -euo pipefail

: "${GITHUB_REPOSITORY:?}" "${GITHUB_SHA:?}"
WAIT="${GATE_WAIT_SECONDS:-3000}"
INTERVAL="${GATE_INTERVAL_SECONDS:-30}"
# CI's run exists within seconds of a push. None after this long means none is
# coming: a commit inside a merged pull request, behind main, that was never
# pushed to main on its own.
MISSING_GRACE="${GATE_MISSING_GRACE_SECONDS:-120}"
CI_WORKFLOW="${CI_WORKFLOW:-ci.yml}"

fail() { echo "::error::$*" >&2; exit 1; }

# On main: the commit is main itself or behind it. "ahead" or "diverged" means
# the tag points at a commit main does not contain.
status=$(gh api "repos/$GITHUB_REPOSITORY/compare/main...$GITHUB_SHA" --jq .status) \
  || fail "Could not compare $GITHUB_SHA with main."
case "$status" in
  identical | behind) echo "$GITHUB_SHA is on main." ;;
  *) fail "The release's commit $GITHUB_SHA is not on main (compared with main: $status). Release only from main." ;;
esac

# CI's run for that commit on main. The newest, if it was run more than once;
# its conclusion is that of its latest attempt, so a re-run that passed counts.
waited=0
while :; do
  run=$(gh api "repos/$GITHUB_REPOSITORY/actions/workflows/$CI_WORKFLOW/runs?head_sha=$GITHUB_SHA&event=push&per_page=1" \
    --jq '.workflow_runs[0] // {} | [.status // "missing", .conclusion // "", .html_url // ""] | join("|")') \
    || fail "Could not read CI's runs for $GITHUB_SHA."
  IFS="|" read -r run_status conclusion url <<< "$run"
  if [ "$run_status" = completed ]; then
    [ "$conclusion" = success ] && { echo "CI passed for $GITHUB_SHA: $url"; exit 0; }
    fail "CI did not pass for $GITHUB_SHA ($conclusion): $url. Fix main, or re-run CI there, and publish a new release."
  fi
  if [ "$run_status" = missing ] && [ "$waited" -ge "$MISSING_GRACE" ]; then
    fail "CI never ran for $GITHUB_SHA on main. Release a commit that was pushed to main (a merge commit, or main's head)."
  fi
  if [ "$waited" -ge "$WAIT" ]; then
    fail "CI had not finished for $GITHUB_SHA after ${WAIT}s ($run_status): $url"
  fi
  echo "CI for $GITHUB_SHA: ${run_status}; asking again in ${INTERVAL}s."
  sleep "$INTERVAL"
  waited=$((waited + INTERVAL))
done
