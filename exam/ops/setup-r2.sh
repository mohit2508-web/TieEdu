#!/usr/bin/env bash
# TiEEdu Exam: Cloudflare R2 for nightly backups AND proctoring pictures (L2), in one go.
# Run as root, from the repository on the server:
#   cd /var/www/tiedu && git pull && bash exam/ops/setup-r2.sh
#
# Before running (Cloudflare dashboard → R2 Object Storage, about 5 minutes):
#   1. Create two buckets, both private: tieedu-exam-backups and tieedu-exam-media.
#   2. Manage API tokens → Create API token → "Object Read & Write", apply to those two buckets only.
#      Keep the Access Key ID and Secret Access Key in the password manager (shown once).
#   3. Note the Account ID (R2 overview page).
#   4. On tieedu-exam-media → Settings → CORS policy → paste the policy this script prints
#      (it tries to set it itself first; R2 often needs it done in the dashboard).
# The script asks for the Account ID and the two keys (the secret is not shown while typing).
#
# What it does (safe to run again; each part skips what is already set up):
#   A. aws CLI;  B. backup passphrase (/root/.tieedu/backup-pass, shown once to save);
#   C. exam/ops/backup.env;  D. first backup + nightly cron (02:30);
#   E. restore-drill database user + first drill + monthly cron (1st, 03:30);
#   F. EXAM_MEDIA_S3_* in exam/api/.env + CORS + restart (when no exam is live) + npm run media:check;
#   G. launch:check.
set -euo pipefail

REPO="$(cd "$(dirname "$0")/../.." && pwd)"
API="$REPO/exam/api"
EENV="$API/.env"
BENV="$REPO/exam/ops/backup.env"
PASS=/root/.tieedu/backup-pass
BACKUP_BUCKET="${BACKUP_BUCKET:-tieedu-exam-backups}"
MEDIA_BUCKET="${MEDIA_BUCKET:-tieedu-exam-media}"
WEB_ORIGIN="${EXAM_WEB_ORIGIN:-https://exam.tieedu.in}"
TAG="# exam-backups"
step() { printf '\n\033[1m== %s\033[0m\n' "$1"; }
note() { printf '   %s\n' "$1"; }
die() { printf '\n\033[31mSTOPPED: %s\033[0m\n' "$1" >&2; exit 1; }
get() { { grep "^$2=" "$1" 2>/dev/null || true; } | tail -1 | cut -d= -f2- | tr -d '\r'; }
put() {
  if grep -q "^$2=" "$1"; then sed -i "s|^$2=.*|$2=$3|" "$1"; return; fi
  [ -z "$(tail -c1 "$1")" ] || echo >> "$1"
  printf '%s=%s\n' "$2" "$3" >> "$1"
}
CORS_JSON="{\"CORSRules\":[{\"AllowedOrigins\":[\"$WEB_ORIGIN\"],\"AllowedMethods\":[\"PUT\",\"GET\"],\"AllowedHeaders\":[\"content-type\"],\"MaxAgeSeconds\":3600}]}"
CORS_DASHBOARD="[{\"AllowedOrigins\":[\"$WEB_ORIGIN\"],\"AllowedMethods\":[\"PUT\",\"GET\"],\"AllowedHeaders\":[\"content-type\"],\"MaxAgeSeconds\":3600}]"

step "0. Checks"
[ "$(id -u)" = "0" ] || die "run as root (sudo -i)."
[ -f "$EENV" ] || die "$EENV not found. Run exam/ops/setup-server.sh first."
command -v pg_dump >/dev/null || die "pg_dump not found (postgresql-client-16)."
command -v openssl >/dev/null || die "openssl not found."

# Reuse what is already saved, ask only for what is missing.
ACCOUNT=""; KEY_ID=""; SECRET=""
if [ -f "$BENV" ]; then
  ACCOUNT="$(get "$BENV" EXAM_BACKUP_S3_ENDPOINT | sed -E 's#^https://([^.]+)\.r2\.cloudflarestorage\.com.*#\1#')"
  KEY_ID="$(get "$BENV" AWS_ACCESS_KEY_ID)"; SECRET="$(get "$BENV" AWS_SECRET_ACCESS_KEY)"
fi
case "$ACCOUNT" in ""|*[!0-9a-f]*) ACCOUNT="";; esac
case "$KEY_ID" in ""|PASTE*) KEY_ID="";; esac
case "$SECRET" in ""|PASTE*) SECRET="";; esac
if [ -z "$ACCOUNT" ]; then read -rp "Cloudflare Account ID (R2 overview page): " ACCOUNT; fi
if [ -z "$KEY_ID" ]; then read -rp "R2 Access Key ID: " KEY_ID; fi
if [ -z "$SECRET" ]; then read -rsp "R2 Secret Access Key (not shown): " SECRET; echo; fi
ACCOUNT="$(printf '%s' "$ACCOUNT" | tr -d ' \r' | tr 'A-F' 'a-f')"; KEY_ID="$(printf '%s' "$KEY_ID" | tr -d ' \r')"; SECRET="$(printf '%s' "$SECRET" | tr -d ' \r')"
[[ "$ACCOUNT" =~ ^[0-9a-f]{32}$ ]] || die "the Account ID should be 32 letters/digits (0-9, a-f)."
[ ${#KEY_ID} -ge 20 ] && [ ${#SECRET} -ge 40 ] || die "the access key or secret looks too short; copy them again from Cloudflare."
ENDPOINT="https://$ACCOUNT.r2.cloudflarestorage.com"
note "endpoint $ENDPOINT, buckets $BACKUP_BUCKET and $MEDIA_BUCKET"

step "A. aws CLI"
export PATH="/snap/bin:$PATH"
if ! command -v aws >/dev/null; then snap install aws-cli --classic >/dev/null; fi
aws --version
export AWS_ACCESS_KEY_ID="$KEY_ID" AWS_SECRET_ACCESS_KEY="$SECRET" AWS_DEFAULT_REGION=auto
export AWS_REQUEST_CHECKSUM_CALCULATION=when_required AWS_RESPONSE_CHECKSUM_VALIDATION=when_required
S3="aws s3 --endpoint-url $ENDPOINT"
for b in "$BACKUP_BUCKET" "$MEDIA_BUCKET"; do
  echo "r2 check" | $S3 cp - "s3://$b/setup-check.txt" --only-show-errors \
    || die "cannot write to bucket $b. Check that it exists and that the API token covers it (Object Read & Write)."
  $S3 rm "s3://$b/setup-check.txt" --only-show-errors
  note "bucket $b: write and delete ok"
done

step "B. Backup passphrase"
install -d -m 700 /root/.tieedu
if [ -s "$PASS" ]; then
  note "keeping the existing passphrase ($PASS)"
else
  umask 077; openssl rand -hex 32 > "$PASS"; chmod 600 "$PASS"
  printf '\n\033[33mBACKUP PASSPHRASE (save it in the password manager now, and give a copy to the other super admin;\nwithout it no backup can ever be opened):\033[0m\n\n   %s\n\n' "$(cat "$PASS")"
  read -rp "Saved it? Type yes to continue: " OK; [ "$OK" = "yes" ] || die "save the passphrase first (it is in $PASS), then run this again."
  clear
fi

step "C. exam/ops/backup.env"
grep -qxF "exam/ops/backup.env" "$REPO/.git/info/exclude" 2>/dev/null || echo "exam/ops/backup.env" >> "$REPO/.git/info/exclude"
[ -f "$BENV" ] || { umask 077; : > "$BENV"; }
chmod 600 "$BENV"
put "$BENV" PATH "/snap/bin:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin"
put "$BENV" EXAM_DATABASE_URL "$(get "$EENV" EXAM_DATABASE_URL)"
put "$BENV" EXAM_BACKUP_PASSPHRASE_FILE "$PASS"
put "$BENV" EXAM_BACKUP_BUCKET "$BACKUP_BUCKET"
put "$BENV" EXAM_BACKUP_S3_ENDPOINT "$ENDPOINT"
put "$BENV" AWS_ACCESS_KEY_ID "$KEY_ID"
put "$BENV" AWS_SECRET_ACCESS_KEY "$SECRET"
put "$BENV" AWS_DEFAULT_REGION auto
put "$BENV" AWS_REQUEST_CHECKSUM_CALCULATION when_required
put "$BENV" AWS_RESPONSE_CHECKSUM_VALIDATION when_required
HOOK="$(get "$EENV" EXAM_ALERT_WEBHOOK)"; [ -z "$HOOK" ] || put "$BENV" EXAM_ALERT_WEBHOOK "$HOOK"; unset HOOK
put "$BENV" EXAM_API_DIR "$API"
note "written (git ignores it)"

step "D. First backup and the nightly schedule"
bash "$REPO/exam/ops/backup.sh" || die "the first backup failed (see above)."
TMP="$(mktemp)"; crontab -l 2>/dev/null > "$TMP" || true
grep -q "exam/ops/backup.sh" "$TMP" || echo "30 2 * * * $REPO/exam/ops/backup.sh >> /var/log/tieedu-exam-backup.log 2>&1 $TAG" >> "$TMP"

step "E. Restore drill"
if [ -z "$(get "$BENV" EXAM_DRILL_ADMIN_URL)" ]; then
  DPW="$(openssl rand -hex 24)"
  if [ "$(sudo -u postgres psql -tAc "SELECT 1 FROM pg_roles WHERE rolname='exam_drill'")" = "1" ]; then
    sudo -u postgres psql -qc "ALTER ROLE exam_drill LOGIN CREATEDB PASSWORD '$DPW';"
  else
    sudo -u postgres psql -qc "CREATE ROLE exam_drill LOGIN CREATEDB PASSWORD '$DPW';"
  fi
  put "$BENV" EXAM_DRILL_ADMIN_URL "postgres://exam_drill:$DPW@127.0.0.1:5432/postgres"
  unset DPW
  note "database user exam_drill (may only create and drop its own scratch database)"
fi
bash "$REPO/exam/ops/restore-drill.sh" || die "the first restore drill failed (see above). The backup itself is in R2."
grep -q "exam/ops/restore-drill.sh" "$TMP" || echo "30 3 1 * * $REPO/exam/ops/restore-drill.sh >> /var/log/tieedu-exam-restore-drill.log 2>&1 $TAG" >> "$TMP"
crontab "$TMP"; rm -f "$TMP"
note "cron: backup 02:30 nightly, restore drill 03:30 on the 1st (crontab -l)"

step "F. Proctoring pictures (L2)"
if aws s3api put-bucket-cors --endpoint-url "$ENDPOINT" --bucket "$MEDIA_BUCKET" --cors-configuration "$CORS_JSON" 2>/dev/null; then
  note "CORS set on $MEDIA_BUCKET"
else
  note "Could not set CORS with this token (normal for R2). In Cloudflare: R2 → $MEDIA_BUCKET → Settings → CORS policy → Edit, paste:"
  printf '\n%s\n\n' "$CORS_DASHBOARD"
fi
cp -p "$EENV" "$EENV.before-r2"
put "$EENV" EXAM_MEDIA_S3_ENDPOINT "$ENDPOINT"
put "$EENV" EXAM_MEDIA_S3_REGION auto
put "$EENV" EXAM_MEDIA_S3_BUCKET "$MEDIA_BUCKET"
put "$EENV" EXAM_MEDIA_S3_KEY "$KEY_ID"
put "$EENV" EXAM_MEDIA_S3_SECRET "$SECRET"
unset KEY_ID SECRET
if (cd "$API" && npm run --silent deploy:guard) >/dev/null 2>&1; then
  pm2 restart tieedu-exam-api --update-env >/dev/null && note "API restarted with object storage"
  sleep 4
else
  note "An exam is live: API NOT restarted. Later: pm2 restart tieedu-exam-api --update-env"
fi
(cd "$API" && npm run --silent media:check) || note "Fix the ❌ above (usually the CORS policy in the dashboard), then: cd $API && npm run media:check"

step "G. Launch check"
(cd "$API" && npm run --silent launch:check) || true
printf '\n\033[1mDone.\033[0m Watch the Telegram bot: a failed backup or drill sends 🔴.\n'
note "Camera-proctored demo exam: cd $API && npm run live:demo -- --author <admin email> --reviewer <other admin email>  (adds PROC1)"
