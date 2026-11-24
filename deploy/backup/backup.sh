#!/bin/sh
# Backs up the database: `backup schedule` once a day at BACKUP_AT (UTC),
# for as long as the container runs; `backup now` once, straight away.
#
#   docker compose exec backup backup now
#
# Each run writes one pg_dump custom-format file to /backups (deploy/backups on
# the server), keeps BACKUP_KEEP_DAYS days of them there, and copies the new
# one to BACKUP_BUCKET when that is set. A backup that lives only on the server
# it backs up is lost with the server, so set the bucket.
#
# It connects as the owner role. pg_dump turns row-level security off and
# fails rather than dump a filtered table, and only the owner can see every
# organisation's rows; corelearn_app would fail on the first tenant table.
#
# Restoring is in docs/DEPLOY.md.
set -eu

: "${BACKUP_AT:=03:00}"
: "${BACKUP_KEEP_DAYS:=14}"
: "${BACKUP_REGION:=auto}"

# Every step checks its own result: called as `backup_once || ...`, the shell
# ignores `set -e` inside it, and a failed dump would otherwise be reported as
# written and then copied.
backup_once() {
  stamp=$(date -u +%Y%m%dT%H%M%SZ)
  file="/backups/corelearn-$stamp.dump"

  # To a .partial name first, so an interrupted dump never looks like a good one.
  pg_dump --format=custom --file="$file.partial" || return 1
  mv "$file.partial" "$file" || return 1
  echo "backup: wrote $file ($(du -h "$file" | cut -f1))"

  if [ -n "${BACKUP_BUCKET:-}" ]; then
    # R2 checks payloads its own way; the CLI's default trailing checksums are
    # for S3 itself. "when_required" sends only what every S3-compatible store
    # accepts.
    AWS_REQUEST_CHECKSUM_CALCULATION=when_required \
    AWS_RESPONSE_CHECKSUM_VALIDATION=when_required \
      aws s3 cp "$file" "s3://$BACKUP_BUCKET/postgres/$(basename "$file")" \
        --endpoint-url "$BACKUP_ENDPOINT" --region "$BACKUP_REGION" --only-show-errors \
      || return 1
    echo "backup: copied to s3://$BACKUP_BUCKET/postgres/"
  else
    echo "backup: BACKUP_BUCKET is not set, so this copy exists only on this server" >&2
  fi

  find /backups -name 'corelearn-*.dump' -mtime "+$BACKUP_KEEP_DAYS" -delete
  find /backups -name '*.partial' -mmin +60 -delete
}

seconds_until_next_run() {
  now=$(date -u +%s)
  hour=${BACKUP_AT%%:*}
  minute=${BACKUP_AT##*:}
  # Seconds since midnight UTC, now and at the run time; the gap, wrapped to
  # tomorrow when today's has passed.
  today=$(( now % 86400 ))
  at=$(( ${hour#0} * 3600 + ${minute#0} * 60 ))
  wait=$(( (at - today + 86400) % 86400 ))
  [ "$wait" -eq 0 ] && wait=86400
  echo "$wait"
}

case "${1:-schedule}" in
  now)
    backup_once
    ;;
  schedule)
    echo "backup: daily at $BACKUP_AT UTC, keeping $BACKUP_KEEP_DAYS days"
    while true; do
      sleep "$(seconds_until_next_run)"
      # A failed night is logged and the schedule carries on: tomorrow's
      # attempt is worth more than a container stuck restarting.
      backup_once || echo "backup: FAILED at $(date -u +%FT%TZ)" >&2
    done
    ;;
  *)
    echo "usage: backup [now|schedule]" >&2
    exit 2
    ;;
esac
