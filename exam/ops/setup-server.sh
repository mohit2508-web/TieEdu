#!/usr/bin/env bash
# TiEEdu Exam: set up exam.tieedu.in on the current VPS (Stage A, plan §9.5). Safe to run again:
# every step checks first and skips what is already done. Stops at the first error.
#
# Run as root, from the repository on the server, after `git pull` on main:
#   cd /var/www/tiedu
#   SUPER_ADMIN_IPS="<your office/home public IP>" CERT_EMAIL="<email for TLS notices>" bash exam/ops/setup-server.sh
#
# What it does:
#   1. a separate database tieedu_exam with its own user (the main site's user cannot connect to it);
#   2. exam/api/.env with keys generated here (never typed, never sent anywhere);
#   3. exam/web/.env.production;
#   4. installs and builds the API and the web app, applies the database migrations;
#   5. starts (or reloads) both with PM2, with memory caps;
#   6. the Nginx site for exam.tieedu.in;
#   7. TLS with certbot, once the DNS record points at this server;
#   8. cron: the monitor (every minute) and the audit check (nightly);
#   9. health check and launch:check.
# What it does NOT do (needs you): the DNS record, the first super admin, object storage, backups,
# the code runner, the tieedu.in bridge. The script prints these at the end.
set -euo pipefail

DOMAIN="${EXAM_DOMAIN:-exam.tieedu.in}"
REPO="$(cd "$(dirname "$0")/../.." && pwd)"
API="$REPO/exam/api"
WEB="$REPO/exam/web"
step() { printf '\n\033[1m== %s\033[0m\n' "$1"; }
note() { printf '   %s\n' "$1"; }
die() { printf '\n\033[31mSTOPPED: %s\033[0m\n' "$1" >&2; exit 1; }
rand_hex() { node -e "console.log(require('crypto').randomBytes($1).toString('hex'))"; }

step "0. Checks"
[ "$(id -u)" = "0" ] || die "run as root (sudo -i), so it can set up Postgres, Nginx and cron."
[ -d "$API" ] && [ -d "$WEB" ] || die "exam/ not found under $REPO. Run 'git pull' on main first."
command -v node >/dev/null || die "node is not installed."
command -v pm2 >/dev/null || die "pm2 is not installed."
command -v psql >/dev/null || die "psql is not installed (Postgres 16 should already be on this server)."
command -v nginx >/dev/null || die "nginx is not installed."
NODE_MAJOR="$(node -p 'process.versions.node.split(".")[0]')"
[ "$NODE_MAJOR" -ge 18 ] || die "Node 18 or newer is needed (found $(node -v))."
FREE_GB="$(df -BG --output=avail "$REPO" | tail -1 | tr -dc 0-9)"
[ "$FREE_GB" -ge 5 ] || die "less than 5 GB free on disk ($FREE_GB GB)."
note "repo $REPO, node $(node -v), ${FREE_GB} GB free"
# First install: everything needed for .env must be known BEFORE the database user is created
# (its password is shown only once, when it is written into .env).
if [ ! -f "$API/.env" ] && [ -z "${SUPER_ADMIN_IPS:-}" ]; then
  die "set SUPER_ADMIN_IPS=\"<your public IP>\" (super admins can sign in only from there; find it at https://ifconfig.me)."
fi

# Updating a running install: never restart during a live exam.
if pm2 describe tieedu-exam-api >/dev/null 2>&1 && [ -f "$API/.env" ]; then
  step "0b. Deploy freeze check (an exam may be running)"
  (cd "$API" && npm run --silent deploy:guard) || die "an exam is live or starts within 60 minutes. Try again later (or see OPERATIONS.md §2)."
fi

step "1. Database tieedu_exam and user exam_app"
ROLE_EXISTS="$(sudo -u postgres psql -tAc "SELECT 1 FROM pg_roles WHERE rolname='exam_app'")"
DB_EXISTS="$(sudo -u postgres psql -tAc "SELECT 1 FROM pg_database WHERE datname='tieedu_exam'")"
DB_PASSWORD=""
if [ "$ROLE_EXISTS" != "1" ]; then
  [ -f "$API/.env" ] && die "exam/api/.env exists but the exam_app user does not. Restore the database or move .env away first."
  DB_PASSWORD="$(rand_hex 24)"
  sudo -u postgres psql -v ON_ERROR_STOP=1 -qc "CREATE ROLE exam_app LOGIN PASSWORD '$DB_PASSWORD';"
  note "created user exam_app"
else
  note "user exam_app already exists"
fi
if [ "$DB_EXISTS" != "1" ]; then
  sudo -u postgres psql -v ON_ERROR_STOP=1 -qc "CREATE DATABASE tieedu_exam OWNER exam_app;"
  note "created database tieedu_exam"
else
  note "database tieedu_exam already exists"
fi
# Only exam_app may connect: the main site's database user must not read exam data.
sudo -u postgres psql -v ON_ERROR_STOP=1 -qc "REVOKE CONNECT ON DATABASE tieedu_exam FROM PUBLIC; GRANT CONNECT ON DATABASE tieedu_exam TO exam_app;"
note "only exam_app can connect to tieedu_exam"

step "2. exam/api/.env"
if [ ! -f "$API/.env" ]; then
  [ -n "$DB_PASSWORD" ] || die "exam/api/.env is missing but the database password is unknown (the user existed already). Write .env by hand (exam/README.md step 2)."
  [ -n "${SUPER_ADMIN_IPS:-}" ] || die "set SUPER_ADMIN_IPS=\"<your public IP>\" (super admins can sign in only from there; find it at https://ifconfig.me)."
  umask 077
  cat > "$API/.env" <<ENV
NODE_ENV=production
EXAM_DATABASE_URL=postgres://exam_app:${DB_PASSWORD}@127.0.0.1:5432/tieedu_exam
EXAM_DATABASE_SSL=0
EXAM_DATA_KEY=$(rand_hex 32)
EXAM_HEALTH_TOKEN=$(rand_hex 24)
EXAM_SUPER_ADMIN_IPS=${SUPER_ADMIN_IPS}
EXAM_WEB_URL=https://${DOMAIN}
EXAM_PORT=5100
EXAM_TRUST_PROXY=1
# Later (exam/LAUNCH_CHECKLIST.md): EXAM_MEDIA_S3_*, EXAM_PISTON_URL/KEY, EXAM_TIEEDU_*, EXAM_ALERT_WEBHOOK
ENV
  chmod 600 "$API/.env"
  note "written with new keys (chmod 600)"
  KEYS_NEW=1
else
  note "already there: kept as it is"
fi

step "3. exam/web/.env.production"
if [ ! -f "$WEB/.env.production" ]; then
  cat > "$WEB/.env.production" <<ENV
NEXT_PUBLIC_SITE_URL=https://${DOMAIN}
NEXT_PUBLIC_SECURITY_CONTACT=mailto:security@tieedu.in
# Fill in before launch (privacy notice): NEXT_PUBLIC_LEGAL_NAME, NEXT_PUBLIC_GRIEVANCE_NAME, NEXT_PUBLIC_GRIEVANCE_EMAIL
# After the lawyer's review: NEXT_PUBLIC_PRIVACY_REVIEWED=1
ENV
  note "written"
else
  note "already there: kept as it is"
fi

step "4. Install, build, migrate"
export NODE_OPTIONS="--max-old-space-size=2048"
(cd "$API" && npm ci --no-audit --no-fund && npm run build && npm run migrate)
(cd "$WEB" && npm ci --no-audit --no-fund && npm run build)
note "built; database migrations applied"

step "5. PM2"
if pm2 describe tieedu-exam-api >/dev/null 2>&1; then
  pm2 reload tieedu-exam-api --update-env
else
  pm2 start dist/server.js --name tieedu-exam-api --cwd "$API" --max-memory-restart 400M
fi
if pm2 describe tieedu-exam-web >/dev/null 2>&1; then
  pm2 reload tieedu-exam-web --update-env
else
  pm2 start npm --name tieedu-exam-web --cwd "$WEB" --max-memory-restart 500M -- start
fi
pm2 save >/dev/null
for i in $(seq 1 30); do curl -fsS -m 3 http://127.0.0.1:5100/v1/health >/dev/null 2>&1 && break; sleep 1; done
curl -fsS -m 3 http://127.0.0.1:5100/v1/health >/dev/null || die "the API did not start: pm2 logs tieedu-exam-api"
note "API and web running (pm2 ls)"

step "6. Nginx site for $DOMAIN"
SITE="/etc/nginx/sites-available/$DOMAIN"
if [ ! -f "$SITE" ]; then
  cat > "$SITE" <<NGINX
server {
  listen 80;
  server_name ${DOMAIN};
  client_max_body_size 12m;
  location /v1/ { proxy_pass http://127.0.0.1:5100; proxy_set_header Host \$host; proxy_set_header X-Forwarded-For \$remote_addr; proxy_set_header X-Forwarded-Proto https; proxy_read_timeout 60s; }
  location /_next/image { return 404; }
  location / { proxy_pass http://127.0.0.1:3100; proxy_set_header Host \$host; proxy_set_header X-Forwarded-For \$remote_addr; proxy_set_header X-Forwarded-Proto https; }
}
NGINX
  ln -sf "$SITE" "/etc/nginx/sites-enabled/$DOMAIN"
  nginx -t || die "nginx config test failed (nothing reloaded)."
  systemctl reload nginx
  note "site added and nginx reloaded"
else
  note "already there: kept as it is"
fi

step "7. TLS (https)"
# IPv4 on both sides: the A record (this server may prefer IPv6 when asked "what is my IP").
SERVER_IP="$(curl -4 -fsS -m 5 https://ifconfig.me || true)"
DNS_IP="$(getent ahostsv4 "$DOMAIN" | awk '{print $1}' | head -1 || true)"
if [ -n "$DNS_IP" ] && [ "$DNS_IP" = "$SERVER_IP" ]; then
  if [ -d "/etc/letsencrypt/live/$DOMAIN" ]; then
    note "certificate already there"
  elif command -v certbot >/dev/null; then
    [ -n "${CERT_EMAIL:-}" ] || die "set CERT_EMAIL=\"<email>\" for certificate expiry notices."
    certbot --nginx -d "$DOMAIN" --non-interactive --agree-tos -m "$CERT_EMAIL" --redirect
    note "certificate issued; http now redirects to https"
  else
    note "certbot is not installed: apt install certbot python3-certbot-nginx, then run this script again."
  fi
else
  note "DNS for $DOMAIN does not point here yet (DNS: ${DNS_IP:-none}, this server: ${SERVER_IP:-unknown})."
  note "Add an A record: $DOMAIN -> ${SERVER_IP:-<server IPv4>} (IPv4), wait a few minutes, then run this script again."
fi

step "8. Cron: monitor every minute, audit check nightly"
CRON_TAG="# tieedu-exam"
TMP="$(mktemp)"
crontab -l 2>/dev/null | grep -v "$CRON_TAG" > "$TMP" || true
cat >> "$TMP" <<CRON
* * * * * cd $API && set -a && . ./.env && set +a && npm run --silent monitor >> /var/log/tieedu-exam-monitor.log 2>&1 $CRON_TAG
0 3 * * * cd $API && npm run --silent audit:verify >> /var/log/tieedu-exam-audit.log 2>&1 $CRON_TAG
# Backups: when object storage is ready (exam/ops/backup.sh header) add:
# 30 2 * * * $REPO/exam/ops/backup.sh >> /var/log/tieedu-exam-backup.log 2>&1 $CRON_TAG
# 30 3 1 * * $REPO/exam/ops/restore-drill.sh >> /var/log/tieedu-exam-restore-drill.log 2>&1 $CRON_TAG
CRON
crontab "$TMP"
rm -f "$TMP"
note "installed (crontab -l)"

step "9. Health and launch check"
curl -fsS -m 5 http://127.0.0.1:5100/v1/health && echo
(cd "$API" && npm run --silent launch:check) || true

step "Done. What only you can do next"
if [ "${KEYS_NEW:-0}" = "1" ]; then
  note "1. NOW: copy EXAM_DATA_KEY from $API/.env to a safe place OFF this server (two owners)."
  note "   If it is lost, every staff member must set up two-factor again and stored questions cannot be read."
fi
note "2. DNS A record for $DOMAIN (if step 7 said so), then run this script again for https."
note "3. First super admin:  cd $API && npm run bootstrap:super-admin -- --email <you> --name \"<name>\""
note "   Open the printed link from the allowed IP, set the password, scan the QR, save the recovery codes;"
note "   then invite the SECOND super admin from the console."
note "4. Then exam/LAUNCH_CHECKLIST.md: object storage, backups, code runner, tieedu.in bridge, alerts."
