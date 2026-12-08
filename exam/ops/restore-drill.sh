#!/usr/bin/env bash
# TiEEdu Exam: monthly restore drill (plan §9.4 "a restore drill every month"). A backup that has never
# been restored is not a backup. Cron, e.g. the 1st of every month at 03:30:
#   30 3 1 * * /srv/tieedu/exam/ops/restore-drill.sh >> /var/log/tieedu-exam-restore-drill.log 2>&1
#
# What it does (never touches the live database):
#   1. downloads the newest daily backup and checks its sha256;
#   2. decrypts it and restores it into a scratch database (tieedu_exam_drill);
#   3. checks that the audit hash chain verifies and key tables have rows;
#   4. drops the scratch database and prints a one-line result (and alerts on failure).
# Needs the same backup.env as backup.sh, plus:
#   EXAM_DRILL_ADMIN_URL   postgres://…/postgres  (a user that may CREATE and DROP the scratch database)
#   EXAM_DRILL_DB          default tieedu_exam_drill (must NOT be the live database name)
#   EXAM_API_DIR           default /srv/tieedu/exam/api (for npm run audit:verify)
set -euo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"
[ -f "$HERE/backup.env" ] && set -a && . "$HERE/backup.env" && set +a

: "${EXAM_BACKUP_PASSPHRASE_FILE:?}" "${EXAM_BACKUP_BUCKET:?}" "${EXAM_BACKUP_S3_ENDPOINT:?}" "${EXAM_DRILL_ADMIN_URL:?EXAM_DRILL_ADMIN_URL is not set}"
DRILL_DB="${EXAM_DRILL_DB:-tieedu_exam_drill}"
API_DIR="${EXAM_API_DIR:-/srv/tieedu/exam/api}"
[ "$DRILL_DB" != "tieedu_exam" ] || { echo "refusing: the drill database must not be the live one" >&2; exit 1; }
S3="aws s3 --endpoint-url $EXAM_BACKUP_S3_ENDPOINT"
WORK="$(mktemp -d)"
STARTED="$(date +%s)"

fail() {
  echo "$(date -u +%FT%TZ) RESTORE DRILL FAILED: $1" >&2
  if [ -n "${EXAM_ALERT_WEBHOOK:-}" ]; then
    curl -fsS -m 10 -H 'content-type: application/json' -d "{\"text\":\"🔴 TiEEdu Exam restore drill failed: $1\"}" "$EXAM_ALERT_WEBHOOK" >/dev/null || true
  fi
  cleanup
  exit 1
}
cleanup() {
  psql "$EXAM_DRILL_ADMIN_URL" -qAt -c "DROP DATABASE IF EXISTS \"$DRILL_DB\";" >/dev/null 2>&1 || true
  rm -rf -- "$WORK"
}
trap 'fail "line $LINENO"' ERR

LATEST="$($S3 ls "s3://$EXAM_BACKUP_BUCKET/daily/" | awk '{print $4}' | grep -E '\.dump\.enc$' | sort | tail -n 1)"
[ -n "$LATEST" ] || fail "no backups found in s3://$EXAM_BACKUP_BUCKET/daily/"
$S3 cp "s3://$EXAM_BACKUP_BUCKET/daily/$LATEST" "$WORK/b.enc" --only-show-errors
$S3 cp "s3://$EXAM_BACKUP_BUCKET/daily/$LATEST.sha256" "$WORK/b.sha256" --only-show-errors
[ "$(sha256sum "$WORK/b.enc" | awk '{print $1}')" = "$(cat "$WORK/b.sha256")" ] || fail "checksum mismatch for $LATEST"

openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -pass "file:$EXAM_BACKUP_PASSPHRASE_FILE" -in "$WORK/b.enc" -out "$WORK/b.dump"
psql "$EXAM_DRILL_ADMIN_URL" -qAt -c "DROP DATABASE IF EXISTS \"$DRILL_DB\";"
psql "$EXAM_DRILL_ADMIN_URL" -qAt -c "CREATE DATABASE \"$DRILL_DB\";"
DRILL_URL="$(echo "$EXAM_DRILL_ADMIN_URL" | sed -E "s#/[^/?]+(\?|$)#/$DRILL_DB\1#")"
pg_restore --no-owner --no-privileges --exit-on-error -d "$DRILL_URL" "$WORK/b.dump"

# The audit chain must verify on the restored copy (same check as the daily cron).
( cd "$API_DIR" && EXAM_DATABASE_URL="$DRILL_URL" npm run --silent audit:verify ) > "$WORK/audit.json" || fail "audit chain does not verify on the restored copy: $(cat "$WORK/audit.json")"
COUNTS="$(psql "$DRILL_URL" -qAt -c "SELECT 'migrations=' || (SELECT MAX(version) FROM ex_schema_migration) || ' staff=' || (SELECT COUNT(*) FROM ex_staff) || ' candidates=' || (SELECT COUNT(*) FROM ex_candidate) || ' attempts=' || (SELECT COUNT(*) FROM ex_attempt) || ' audit=' || (SELECT COUNT(*) FROM ex_audit);")"
echo "$COUNTS" | grep -q 'staff=0' && fail "restored copy has no staff rows: $COUNTS"

AUDIT="$(cat "$WORK/audit.json")"
trap - ERR
cleanup
echo "$(date -u +%FT%TZ) restore drill ok: $LATEST restored in $(( $(date +%s) - STARTED )) s; $COUNTS; audit $AUDIT"
