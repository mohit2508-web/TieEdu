#!/usr/bin/env bash
# =============================================================================
# tpo.tieedu.in — TiEEdu Placement Cloud on its own host.
#
# The portal is part of the main tieedu.in Next app (pages under /tpo); this
# script only gives it a host name. Nothing new is installed or started:
#   1. checks (root, nginx, the main site's nginx block);
#   2. finds the port the main site's Next server listens on;
#   3. adds an nginx block for tpo.tieedu.in that sends everything there,
#      with the Host header intact (frontend middleware.ts maps
#      tpo.tieedu.in/<path> → /tpo/<path>);
#   4. TLS with certbot once the DNS record points here;
#   5. with SET_ENV=1, adds the two settings that switch the rest on
#      (old tieedu.in/tpo links redirect here; invite emails use this host)
#      and tells you the rebuild to run;
#   6. checks https://tpo.tieedu.in/login answers.
#
# Before running: Cloudflare DNS record  tpo  A  <this server's IPv4>,
# "DNS only" (grey cloud) like exam, at least for the first certificate.
#
# Usage (on the server, from the repo):
#   git pull
#   sudo CERT_EMAIL="you@example.com" bash ops/tpo/setup-tpo-host.sh
#   # after https://tpo.tieedu.in/login opens in your browser:
#   sudo SET_ENV=1 bash ops/tpo/setup-tpo-host.sh
#
# Safe to run again: every step checks first and keeps what is already there.
# Options: DOMAIN (default tpo.tieedu.in), MAIN_DOMAIN (tieedu.in),
#          FRONT_UPSTREAM (e.g. http://127.0.0.1:3000, if detection fails),
#          TIEEDU_DIR (/var/www/tiedu).
# =============================================================================
set -euo pipefail

DOMAIN="${DOMAIN:-tpo.tieedu.in}"
MAIN_DOMAIN="${MAIN_DOMAIN:-tieedu.in}"
TIEEDU_DIR="${TIEEDU_DIR:-/var/www/tiedu}"

step() { printf '\n\033[1;36m== %s\033[0m\n' "$1"; }
note() { printf '   %s\n' "$1"; }
die()  { printf '\n\033[1;31mSTOP: %s\033[0m\n' "$1" >&2; exit 1; }

step "1. Checks"
[ "$(id -u)" = "0" ] || die "run with sudo."
command -v nginx >/dev/null || die "nginx is not installed."
MAIN_CONF="$(grep -lE "server_name[^;]*[[:space:]]${MAIN_DOMAIN//./\\.}([[:space:]]|;)" /etc/nginx/sites-enabled/* 2>/dev/null | head -1 || true)"
[ -n "$MAIN_CONF" ] || [ -n "${FRONT_UPSTREAM:-}" ] || die "could not find the nginx block for ${MAIN_DOMAIN}. Set FRONT_UPSTREAM=http://127.0.0.1:<next port> and run again."
note "main site block: ${MAIN_CONF:-<not used, FRONT_UPSTREAM given>}"

step "2. Where the main site's Next app listens"
if [ -z "${FRONT_UPSTREAM:-}" ]; then
  # The proxy_pass inside "location / { ... }" of the main site's block.
  FRONT_UPSTREAM="$(awk '/location[[:space:]]+\/[[:space:]]*\{/{inloc=1} inloc && /proxy_pass/{gsub(/;/,"",$2); print $2; exit}' "$MAIN_CONF" || true)"
fi
[ -n "$FRONT_UPSTREAM" ] || die "no proxy_pass found under 'location /' in $MAIN_CONF. Set FRONT_UPSTREAM and run again."
case "$FRONT_UPSTREAM" in
  http://127.0.0.1:*|http://localhost:*) ;;
  *) note "upstream is $FRONT_UPSTREAM (not a local port: check this is the Next app, not the API)";;
esac
curl -fsS -m 5 -o /dev/null -H "Host: ${DOMAIN}" "${FRONT_UPSTREAM%/}/login" \
  && note "Next app answers on $FRONT_UPSTREAM for Host ${DOMAIN}" \
  || note "warning: ${FRONT_UPSTREAM%/}/login did not answer yet (deploy the current main first)."

step "3. Nginx site for $DOMAIN"
SITE="/etc/nginx/sites-available/$DOMAIN"
if [ ! -f "$SITE" ]; then
  cat > "$SITE" <<NGINX
# TiEEdu Placement Cloud (ops/tpo/setup-tpo-host.sh). Everything goes to the
# main Next app; frontend middleware.ts serves the portal for this host.
server {
  listen 80;
  server_name ${DOMAIN};
  client_max_body_size 12m;

  add_header X-Robots-Tag "noindex, nofollow" always;
  add_header X-Frame-Options "DENY" always;
  add_header X-Content-Type-Options "nosniff" always;
  add_header Referrer-Policy "strict-origin-when-cross-origin" always;
  add_header Permissions-Policy "camera=(), microphone=(), geolocation=()" always;

  location / {
    proxy_pass ${FRONT_UPSTREAM%/};
    proxy_http_version 1.1;
    proxy_set_header Host \$host;
    proxy_set_header X-Forwarded-Host \$host;
    proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto https;
    proxy_read_timeout 60s;
  }
}
NGINX
  ln -sf "$SITE" "/etc/nginx/sites-enabled/$DOMAIN"
  nginx -t || { rm -f "/etc/nginx/sites-enabled/$DOMAIN"; die "nginx config test failed (nothing reloaded, site removed)."; }
  systemctl reload nginx
  note "site added and nginx reloaded"
else
  note "already there: kept as it is ($SITE)"
fi

step "4. TLS (https)"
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
  note "Cloudflare: add A record  tpo -> ${SERVER_IP:-<server IPv4>}  (DNS only), wait a few minutes, run again."
fi

step "5. Settings that switch the rest on"
add_env() { # file key value
  local f="$1" k="$2" v="$3"
  [ -f "$f" ] || { note "skip: $f does not exist"; return; }
  if grep -qE "^${k}=" "$f"; then note "$k already set in $f (kept)"; else printf '\n%s=%s\n' "$k" "$v" >> "$f"; note "added $k to $f"; fi
}
if [ "${SET_ENV:-0}" = "1" ]; then
  add_env "$TIEEDU_DIR/backend/.env" PLACEMENT_PORTAL_URL "https://$DOMAIN"
  # The portal's pages call the API on the main site's origin
  # (NEXT_PUBLIC_API_URL), so the API must allow this origin too. An empty
  # CORS_ORIGIN already allows every origin and is left alone.
  BACK_ENV="$TIEEDU_DIR/backend/.env"
  if [ -f "$BACK_ENV" ] && grep -qE '^CORS_ORIGIN=.+' "$BACK_ENV"; then
    if grep -E '^CORS_ORIGIN=' "$BACK_ENV" | grep -q "https://$DOMAIN"; then
      note "CORS_ORIGIN already allows https://$DOMAIN (kept)"
    else
      cp "$BACK_ENV" "$BACK_ENV.before-tpo-cors"
      sed -i -E "s|^(CORS_ORIGIN=)(\"?)([^\"#[:space:]]*)(\"?)|\1\2\3,https://$DOMAIN\4|" "$BACK_ENV"
      note "added https://$DOMAIN to CORS_ORIGIN (backup: $BACK_ENV.before-tpo-cors); restart the backend with --update-env"
    fi
  fi
  FRONT_ENV="$TIEEDU_DIR/frontend/.env.production"
  [ -f "$FRONT_ENV" ] || { touch "$FRONT_ENV"; note "created $FRONT_ENV"; }
  add_env "$FRONT_ENV" NEXT_PUBLIC_TPO_PORTAL_URL "https://$DOMAIN"
  note "Now rebuild and restart as in your normal deploy, e.g.:"
  note "  cd $TIEEDU_DIR/frontend && npm run build && pm2 restart <frontend app>"
  note "  cd $TIEEDU_DIR/backend  && npm run build && pm2 restart tiedu-backend"
  note "After that, tieedu.in/tpo/... redirects here and new invites carry https://$DOMAIN/invite/..."
else
  note "not changed (run again with SET_ENV=1 once https://$DOMAIN/login opens in your browser)."
fi

step "6. Check"
if [ -d "/etc/letsencrypt/live/$DOMAIN" ]; then
  CODE="$(curl -s -o /dev/null -w '%{http_code}' -m 10 "https://$DOMAIN/login" || true)"
  ROBOTS="$(curl -s -m 10 "https://$DOMAIN/robots.txt" | tr -d '\r' | head -2 | tr '\n' ' ' || true)"
  note "https://$DOMAIN/login -> HTTP $CODE (want 200)"
  note "robots.txt -> $ROBOTS(want: Disallow: /)"
  [ "$CODE" = "200" ] && printf '\n\033[1;32mOK: https://%s is live.\033[0m\n' "$DOMAIN" || note "not 200 yet: is the current main deployed (frontend/src/middleware.ts)?"
else
  note "no certificate yet, so no https check."
fi
