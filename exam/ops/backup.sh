#!/usr/bin/env bash
# TiEEdu Exam: nightly database backup (plan §9.4). Cron, e.g. 02:30 every night:
#   30 2 * * * /srv/tieedu/exam/ops/backup.sh >> /var/log/tieedu-exam-backup.log 2>&1
#
# What it does:
#   1. pg_dump of the tieedu_exam database only (custom format, compressed);
#   2. encrypts it (AES-256, key from EXAM_BACKUP_PASSPHRASE_FILE) before it leaves the server;
#   3. uploads it to object storage (S3-compatible, e.g. Contabo) under daily/, and on Sundays also weekly/;
#   4. keeps 3 local copies, 14 daily and 8 weekly remote copies.
# Needs: pg_dump (same major version as the server), openssl, aws CLI (aws configure, or the AWS_* env below).
#
# Environment (put in /srv/tieedu/exam/ops/backup.env, chmod 600):
#   EXAM_DATABASE_URL             postgres://…/tieedu_exam (a read-only backup user is enough)
#   EXAM_BACKUP_PASSPHRASE_FILE   file with the encryption passphrase (chmod 600; also keep a copy OFF the server)
#   EXAM_BACKUP_BUCKET            bucket name, e.g. tieedu-exam-backups (private)
#   EXAM_BACKUP_S3_ENDPOINT       e.g. https://eu2.contabostorage.com
#   AWS_ACCESS_KEY_ID / AWS_SECRET_ACCESS_KEY   keys that can write only to that bucket
#   EXAM_BACKUP_LOCAL_DIR         default /var/backups/tieedu-exam
#   EXAM_ALERT_WEBHOOK            optional: POST {text} when the backup fails
set -euo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"
[ -f "$HERE/backup.env" ] && set -a && . "$HERE/backup.env" && set +a

: "${EXAM_DATABASE_URL:?EXAM_DATABASE_URL is not set}"
: "${EXAM_BACKUP_PASSPHRASE_FILE:?EXAM_BACKUP_PASSPHRASE_FILE is not set}"
: "${EXAM_BACKUP_BUCKET:?EXAM_BACKUP_BUCKET is not set}"
: "${EXAM_BACKUP_S3_ENDPOINT:?EXAM_BACKUP_S3_ENDPOINT is not set}"
LOCAL_DIR="${EXAM_BACKUP_LOCAL_DIR:-/var/backups/tieedu-exam}"
KEEP_LOCAL=3
KEEP_DAILY_DAYS=14
KEEP_WEEKLY=8

fail() {
  echo "$(date -u +%FT%TZ) BACKUP FAILED: $1" >&2
  if [ -n "${EXAM_ALERT_WEBHOOK:-}" ]; then
    curl -fsS -m 10 -H 'content-type: application/json' -d "{\"text\":\"🔴 TiEEdu Exam backup failed: $1\"}" "$EXAM_ALERT_WEBHOOK" >/dev/null || true
  fi
  exit 1
}
trap 'fail "line $LINENO"' ERR

[ -r "$EXAM_BACKUP_PASSPHRASE_FILE" ] || fail "passphrase file not readable"
mkdir -p "$LOCAL_DIR"
chmod 700 "$LOCAL_DIR"

STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
NAME="tieedu_exam_${STAMP}.dump.enc"
OUT="$LOCAL_DIR/$NAME"
S3="aws s3 --endpoint-url $EXAM_BACKUP_S3_ENDPOINT"

echo "$(date -u +%FT%TZ) dumping…"
pg_dump --format=custom --compress=6 --no-owner --no-privileges "$EXAM_DATABASE_URL" \
  | openssl enc -aes-256-cbc -pbkdf2 -iter 200000 -salt -pass "file:$EXAM_BACKUP_PASSPHRASE_FILE" -out "$OUT"
SIZE="$(stat -c %s "$OUT")"
[ "$SIZE" -gt 1024 ] || fail "dump is suspiciously small ($SIZE bytes)"
sha256sum "$OUT" | awk '{print $1}' > "$OUT.sha256"

echo "$(date -u +%FT%TZ) uploading $NAME ($SIZE bytes)…"
$S3 cp "$OUT" "s3://$EXAM_BACKUP_BUCKET/daily/$NAME" --only-show-errors
$S3 cp "$OUT.sha256" "s3://$EXAM_BACKUP_BUCKET/daily/$NAME.sha256" --only-show-errors
if [ "$(date -u +%u)" = "7" ]; then
  $S3 cp "$OUT" "s3://$EXAM_BACKUP_BUCKET/weekly/$NAME" --only-show-errors
  $S3 cp "$OUT.sha256" "s3://$EXAM_BACKUP_BUCKET/weekly/$NAME.sha256" --only-show-errors
fi

# Retention: local
ls -1t "$LOCAL_DIR"/tieedu_exam_*.dump.enc 2>/dev/null | tail -n +$((KEEP_LOCAL + 1)) | while read -r f; do rm -f -- "$f" "$f.sha256"; done
# Retention: remote daily (older than KEEP_DAILY_DAYS) and weekly (keep the newest KEEP_WEEKLY)
CUTOFF="$(date -u -d "-${KEEP_DAILY_DAYS} days" +%Y%m%d)"
# (ls fails on an empty prefix, e.g. weekly/ before the first Sunday: not an error.)
{ $S3 ls "s3://$EXAM_BACKUP_BUCKET/daily/" || true; } | awk '{print $4}' | { grep -E '^tieedu_exam_[0-9]{8}T' || true; } | while read -r k; do
  d="${k:12:8}"
  if [ "$d" \< "$CUTOFF" ]; then $S3 rm "s3://$EXAM_BACKUP_BUCKET/daily/$k" --only-show-errors; fi
done
{ $S3 ls "s3://$EXAM_BACKUP_BUCKET/weekly/" || true; } | awk '{print $4}' | { grep -E '^tieedu_exam_[0-9]{8}T.*\.dump\.enc$' || true; } | sort -r | tail -n +$((KEEP_WEEKLY + 1)) | while read -r k; do
  $S3 rm "s3://$EXAM_BACKUP_BUCKET/weekly/$k" --only-show-errors
  $S3 rm "s3://$EXAM_BACKUP_BUCKET/weekly/$k.sha256" --only-show-errors || true
done

echo "$(date -u +%FT%TZ) backup ok: $NAME ($SIZE bytes)"
