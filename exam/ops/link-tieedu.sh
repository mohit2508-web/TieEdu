#!/usr/bin/env bash
# TiEEdu Exam: link exam.tieedu.in with tieedu.in on this server (README "Linking with tieedu.in").
# Run as root, from the repository on the server, after `git pull` on main AND after tieedu.in's
# backend has been built and restarted with that code:
#   cd /var/www/tiedu && bash exam/ops/link-tieedu.sh
#
# What it does (safe to run again; existing secrets are kept):
#   1. two random secrets (introspect, webhook), made here and never printed;
#   2. backend/.env:   TIEEDU_EXAM_BRIDGE_INTROSPECT_SECRET, TIEEDU_EXAM_BRIDGE_WEBHOOK_SECRET;
#   3. exam/api/.env:  EXAM_TIEEDU_BRIDGE_URL, EXAM_TIEEDU_PROVIDER_CODE and the same two secrets;
#   4. the provider row "tieedu_exam" in tieedu.in's database;
#   5. restarts tiedu-backend and tieedu-exam-api (only when no exam is live);
#   6. npm run bridge:check (signed test requests that change nothing).
set -euo pipefail

REPO="$(cd "$(dirname "$0")/../.." && pwd)"
BENV="$REPO/backend/.env"
EENV="$REPO/exam/api/.env"
CODE=tieedu_exam
PREFIX=TIEEDU_EXAM_BRIDGE
BRIDGE_URL="${TIEEDU_BRIDGE_URL:-https://tieedu.in/api/bridge}"
EXAM_URL="${EXAM_PUBLIC_URL:-https://exam.tieedu.in}"
BACKEND_PM2="${TIEEDU_BACKEND_PM2:-tiedu-backend}"
step() { printf '\n\033[1m== %s\033[0m\n' "$1"; }
note() { printf '   %s\n' "$1"; }
die() { printf '\n\033[31mSTOPPED: %s\033[0m\n' "$1" >&2; exit 1; }

get() { { grep "^$2=" "$1" || true; } | tail -1 | cut -d= -f2- | sed -e 's/^["'\'']//' -e 's/["'\'']$//' | tr -d '\r'; }
put() { # file key value (value is hex or a URL: no | characters)
  if grep -q "^$2=" "$1"; then sed -i "s|^$2=.*|$2=$3|" "$1"; return; fi
  [ -z "$(tail -c1 "$1")" ] || echo >> "$1"   # the file may not end with a newline
  printf '%s=%s\n' "$2" "$3" >> "$1"
}

step "0. Checks"
[ "$(id -u)" = "0" ] || die "run as root (sudo -i)."
[ -f "$BENV" ] || die "$BENV not found (tieedu.in backend settings)."
[ -f "$EENV" ] || die "$EENV not found. Run exam/ops/setup-server.sh first."
[ -f "$REPO/backend/dist/lib/skillExamPortal.js" ] && [ -f "$REPO/backend/dist/fellowship/examPortal.js" ] \
  || die "tieedu.in's backend is not built with the exam-portal code yet. Deploy tieedu.in first (git pull, then in backend/: npm ci && npm run build && pm2 restart $BACKEND_PM2)."
pm2 describe "$BACKEND_PM2" >/dev/null 2>&1 || die "PM2 app $BACKEND_PM2 not found (set TIEEDU_BACKEND_PM2=<name>)."
DBURL="$(get "$BENV" DATABASE_URL)"
[ -n "$DBURL" ] || die "DATABASE_URL is not set in backend/.env (tieedu.in's Postgres)."
HAS_TABLE="$(psql "$DBURL" -tAc "SELECT to_regclass('public.drive_provider') IS NOT NULL" 2>/dev/null || true)"
[ "$HAS_TABLE" = "t" ] || die "table drive_provider not found in tieedu.in's database (start $BACKEND_PM2 once with the current code, it creates it)."
(cd "$REPO/exam/api" && npm run --silent deploy:guard) || die "an exam is live or starts within 60 minutes. Try again later."
note "ok: backend built, database reachable, no live exam"

step "1. Secrets"
umask 077
INTRO="$(get "$BENV" "${PREFIX}_INTROSPECT_SECRET")"
HOOK="$(get "$BENV" "${PREFIX}_WEBHOOK_SECRET")"
if [ ${#INTRO} -lt 32 ]; then INTRO="$(openssl rand -hex 32)"; note "new introspect secret"; else note "keeping the existing introspect secret"; fi
if [ ${#HOOK} -lt 32 ] || [ "$HOOK" = "$INTRO" ]; then HOOK="$(openssl rand -hex 32)"; note "new webhook secret"; else note "keeping the existing webhook secret"; fi

step "2. tieedu.in backend/.env"
cp -p "$BENV" "$BENV.before-exam-link"
put "$BENV" "${PREFIX}_INTROSPECT_SECRET" "$INTRO"
put "$BENV" "${PREFIX}_WEBHOOK_SECRET" "$HOOK"
note "set ${PREFIX}_INTROSPECT_SECRET and ${PREFIX}_WEBHOOK_SECRET (copy of the old file: backend/.env.before-exam-link)"

step "3. exam/api/.env"
cp -p "$EENV" "$EENV.before-exam-link"
put "$EENV" EXAM_TIEEDU_BRIDGE_URL "$BRIDGE_URL"
put "$EENV" EXAM_TIEEDU_PROVIDER_CODE "$CODE"
put "$EENV" EXAM_TIEEDU_INTROSPECT_SECRET "$INTRO"
put "$EENV" EXAM_TIEEDU_WEBHOOK_SECRET "$HOOK"
unset INTRO HOOK
note "bridge URL $BRIDGE_URL, provider $CODE"

step "4. Provider row on tieedu.in"
psql "$DBURL" -qtA -v ON_ERROR_STOP=1 <<SQL
INSERT INTO drive_provider (code, name, base_url, launch_url, introspect_url, secret_env_prefix, status)
VALUES ('$CODE', 'TiEEdu Exam', '$EXAM_URL', '$EXAM_URL/sso/tieedu', '', '$PREFIX', 'active')
ON CONFLICT (code) DO UPDATE SET name = EXCLUDED.name, base_url = EXCLUDED.base_url, launch_url = EXCLUDED.launch_url,
  secret_env_prefix = EXCLUDED.secret_env_prefix, status = 'active', updated_at = NOW();
SQL
unset DBURL
note "provider $CODE → $EXAM_URL/sso/tieedu (active)"

step "5. Restart both (a few seconds each)"
pm2 restart "$BACKEND_PM2" --update-env >/dev/null && note "$BACKEND_PM2 restarted"
pm2 restart tieedu-exam-api --update-env >/dev/null && note "tieedu-exam-api restarted"
for i in $(seq 1 30); do curl -fsS -m 3 http://127.0.0.1:5100/v1/health >/dev/null 2>&1 && break; sleep 1; done
curl -fsS -m 3 http://127.0.0.1:5100/v1/health >/dev/null || die "the exam API did not start: pm2 logs tieedu-exam-api (the old settings are in exam/api/.env.before-exam-link)"
sleep 5   # give the tieedu.in backend a moment to listen again

step "6. Test the link"
(cd "$REPO/exam/api" && npm run --silent bridge:check) || die "the link test failed (see above). Old settings: backend/.env.before-exam-link, exam/api/.env.before-exam-link."

printf '\n\033[1mLinked.\033[0m Next (in the consoles, see the handbook):\n'
note "1. TiEEdu Exam ops console: publish an assessment and schedule a TiEEdu exam (or an on-demand one); note its exam id."
note "2. tieedu.in admin: on a skill test / course readiness test / Fellowship programme, switch on 'TiEEdu Exam' and paste that id."
note "3. Try it as a student once: Start on tieedu.in → lands on exam.tieedu.in signed in → finish → result shows on tieedu.in."
