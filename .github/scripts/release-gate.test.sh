#!/usr/bin/env bash
# release-gate.sh against a fake `gh`: nothing here talks to GitHub.
#
#   bash .github/scripts/release-gate.test.sh
set -euo pipefail

here=$(cd "$(dirname "$0")" && pwd)
gate="${RELEASE_GATE_SH:-$here/release-gate.sh}"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
mkdir -p "$work/bin"

# FAKE_COMPARE is what compare answers; FAKE_RUNS is a space-separated list of
# "status:conclusion" answers to successive run lookups (the last repeats), or
# "none" for no run at all.
cat > "$work/bin/gh" <<'FAKE'
#!/usr/bin/env bash
case "$2" in
  repos/corepath/corelearn/compare/main...abc123) echo "$FAKE_COMPARE" ;;
  */actions/workflows/*)
    # The query that picks the run: this commit, pushed to main, in CI.
    case "$2" in
      repos/corepath/corelearn/actions/workflows/ci.yml/runs\?*head_sha=abc123*) ;;
      *) echo "unexpected runs query: $2" >&2; exit 1 ;;
    esac
    case "$2" in *event=push*) ;; *) echo "runs query without event=push: $2" >&2; exit 1 ;; esac
    n=$(cat "$FAKE_COUNT" 2>/dev/null || echo 0); echo $((n + 1)) > "$FAKE_COUNT"
    set -- $FAKE_RUNS; shift $(( n < $# - 1 ? n : $# - 1 )); answer=$1
    if [ "$answer" = none ]; then printf 'missing||\n'
    else printf '%s|%s|https://github.test/run/1\n' "${answer%%:*}" "${answer#*:}"; fi ;;
  *) exit 1 ;;
esac
FAKE
chmod +x "$work/bin/gh"

failures=0
# check NAME COMPARE "RUNS" EXPECTED-EXIT EXPECTED-OUTPUT
check() {
  local output status=0
  rm -f "$work/count"
  output=$(BASH_ENV= PATH="$work/bin:$PATH" FAKE_COUNT="$work/count" FAKE_COMPARE="$2" FAKE_RUNS="$3" \
    GITHUB_REPOSITORY=corepath/corelearn GITHUB_SHA=abc123 GATE_WAIT_SECONDS=4 GATE_INTERVAL_SECONDS=1 \
    GATE_MISSING_GRACE_SECONDS=1 \
    bash "$gate" 2>&1) || status=$?
  if [ "$status" -eq "$4" ] && [[ "$output" == *"$5"* ]]; then
    echo "ok   $1"
  else
    echo "FAIL $1: expected exit $4 and \"$5\", got exit $status:"
    printf '%s\n' "$output" | sed 's/^/       /'
    failures=$((failures + 1))
  fi
}

check "main's commit with CI passed may be released" identical "completed:success" 0 "CI passed"
check "an older commit of main with CI passed may be released" behind "completed:success" 0 "CI passed"
check "CI failed: not released" identical "completed:failure" 1 "CI did not pass"
check "CI cancelled: not released" identical "completed:cancelled" 1 "CI did not pass"
check "CI still running is waited for" identical "in_progress: queued: completed:success" 0 "CI passed"
check "CI still running when the wait ends: not released" identical "in_progress:" 1 "had not finished"
check "CI never ran: not released" identical "none" 1 "CI never ran"
check "CI's run appearing within the grace is waited for" behind "none completed:success" 0 "CI passed"
check "a commit off main: not released" ahead "completed:success" 1 "not on main"
check "a commit diverged from main: not released" diverged "completed:success" 1 "not on main"

if [ "$failures" -gt 0 ]; then echo "$failures case(s) failed."; exit 1; fi
echo "All cases passed."
