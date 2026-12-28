#!/usr/bin/env bash
# Which release deploy.sh picks, with git and docker faked: nothing here talks
# to GitHub, a registry or a server. Run from anywhere:
#
#   bash deploy/test/deploy.test.sh
#
# Each case runs `deploy.sh --check` from a copy of deploy/ with a stand-in
# .env, a state file saying what runs, the tags `git ls-remote` would list and
# the versions whose images the registry has.
set -euo pipefail

here=$(cd "$(dirname "$0")" && pwd)
script="${DEPLOY_SH:-$here/../deploy.sh}"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

mkdir -p "$work/bin" "$work/repo/deploy"
cp "$script" "$work/repo/deploy/deploy.sh"
printf 'PROXY_CADDY_CONTAINER=edge\nDOMAIN=corelearn.test\n' > "$work/repo/deploy/.env"

cat > "$work/bin/git" <<'FAKE'
#!/usr/bin/env bash
[ "$1" = -C ] && shift 2
case "$1" in
  ls-remote) for t in $FAKE_TAGS; do printf '0000000000000000000000000000000000000000\trefs/tags/%s\n' "$t"; done ;;
  *) exit 0 ;;
esac
FAKE

cat > "$work/bin/docker" <<'FAKE'
#!/usr/bin/env bash
if [ "$1 $2" = "manifest inspect" ]; then
  echo "$3" >> "$FAKE_ASKED"
  [ -n "${FAKE_DOCKER_BROKEN:-}" ] && { echo "docker: 'manifest' is not a docker command. docker-buildx: not found" >&2; exit 1; }
  [ -n "${FAKE_REGISTRY_DOWN:-}" ] && { echo "Get \"https://ghcr.io/v2/\": dial tcp: i/o timeout" >&2; exit 1; }
  # Published is a version (all five images) or one image, such as api:1.9.0.
  version="${3##*:}" image="${3##*/corelearn-}"
  for v in $FAKE_PUBLISHED; do
    if [ "$v" = "$version" ] || [ "$v" = "$image" ]; then echo '{}'; exit 0; fi
  done
  echo "no such manifest: $3" >&2
  exit 1
fi
exit 0
FAKE
chmod +x "$work/bin/git" "$work/bin/docker"

failures=0
# check NAME RUNNING "TAGS" "PUBLISHED" EXPECTED-EXIT EXPECTED-OUTPUT
check() {
  local name="$1" running="$2" output status=0
  export FAKE_TAGS="$3" FAKE_PUBLISHED="$4" FAKE_ASKED="$work/asked"
  : > "$FAKE_ASKED"
  rm -rf "$work/state" && mkdir -p "$work/state"
  printf 'current=%s\ncurrent_image=%s\n' "$running" "${running#v}" > "$work/state/release"
  output=$(BASH_ENV= PATH="$work/bin:$PATH" STATE_DIR="$work/state" LOCK_FILE="$work/lock" \
    bash "$work/repo/deploy/deploy.sh" --check 2>&1) || status=$?
  if [ "$status" -eq "$5" ] && [[ "$output" == *"$6"* ]]; then
    echo "ok   $name"
  else
    echo "FAIL $name: expected exit $5 and \"$6\", got exit $status:"
    printf '%s\n' "$output" | sed 's/^/       /'
    failures=$((failures + 1))
  fi
}

check "a published release newer than what runs is the update" \
  v1.8.0 "v1.7.0 v1.8.0 v1.9.0" "1.7.0 1.8.0 1.9.0" 0 "Update available: v1.8.0 -> v1.9.0"

check "a bare tag with no images is skipped, not waited for" \
  v1.8.0 "v1.8.0 v1.9.0" "1.8.0" 0 "Up to date."

check "a hotfix under a bare tag is still found" \
  v1.8.0 "v1.8.0 v1.8.1 v2.0.0" "1.8.0 1.8.1" 0 "Update available: v1.8.0 -> v1.8.1"

check "a release whose images are partly pushed is not ready" \
  v1.8.0 "v1.8.0 v1.9.0" "1.8.0 migrate:1.9.0 api:1.9.0 webapp:1.9.0" 0 "v1.9.0 has no published images"

check "what runs, and anything older, is not asked about" \
  v1.8.0 "v1.6.0 v1.7.0 v1.8.0" "" 0 "Up to date."
if [ -s "$work/asked" ]; then
  echo "FAIL the registry was asked about releases at or below what runs:"; sed 's/^/       /' "$work/asked"
  failures=$((failures + 1))
fi

check "tags that are not plain vX.Y.Z are ignored" \
  v1.8.0 "v1.8.0 v1.9.0-rc.1 vnext" "1.8.0" 0 "Up to date."

FAKE_DOCKER_BROKEN=1 check "a docker that cannot run stops the run, skipping nothing" \
  v1.8.0 "v1.8.0 v1.9.0" "1.9.0" 1 "Could not ask the registry for v1.9.0's images"

FAKE_REGISTRY_DOWN=1 check "a registry that cannot be reached stops the run, skipping nothing" \
  v1.8.0 "v1.8.0 v1.9.0" "1.9.0" 1 "Could not ask the registry for v1.9.0's images"

if [ "$failures" -gt 0 ]; then
  echo "$failures case(s) failed."
  exit 1
fi
echo "All cases passed."
