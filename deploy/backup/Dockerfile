# The nightly database backup: pg_dump from the same Postgres major as the
# server, and the AWS CLI to copy each dump to an S3-compatible bucket off the
# machine. See backup.sh and docs/DECISIONS.md 221.
FROM postgres:18-alpine
RUN apk add --no-cache aws-cli
COPY backup.sh /usr/local/bin/backup
RUN chmod 0755 /usr/local/bin/backup
ENTRYPOINT ["/usr/local/bin/backup"]
CMD ["schedule"]
