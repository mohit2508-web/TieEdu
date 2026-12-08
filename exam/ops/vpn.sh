#!/usr/bin/env bash
# TiEEdu Exam: a small WireGuard VPN on the exam server, so super admins always sign in from a fixed
# address even when their home or office IP changes. Run as root, from the repository on the server:
#
#   bash exam/ops/vpn.sh install          once: WireGuard on UDP 51820, network 10.66.66.0/24
#   bash exam/ops/vpn.sh add <name>       a device (laptop or phone): prints its config and a QR code,
#                                         and adds its VPN address to EXAM_SUPER_ADMIN_IPS
#   bash exam/ops/vpn.sh list             devices and their VPN addresses
#   bash exam/ops/vpn.sh remove <name>    a lost or old device: it can no longer connect
#   bash exam/ops/vpn.sh lock             EXAM_SUPER_ADMIN_IPS = VPN devices only (drops public IPs)
#
# The device routes all its traffic through the server while the VPN is on (full tunnel), so the
# server sees it as 10.66.66.x. Turn the VPN on for super admin work and off afterwards.
# Keys are made here and shown only on this screen: never paste a device config in chat or email.
set -euo pipefail

REPO="$(cd "$(dirname "$0")/../.." && pwd)"
ENV_FILE="$REPO/exam/api/.env"
WG_DIR=/etc/wireguard
CONF="$WG_DIR/wg0.conf"
CLIENTS="$WG_DIR/clients"
NET=10.66.66
PORT="${EXAM_VPN_PORT:-51820}"
die() { printf '\n\033[31mSTOPPED: %s\033[0m\n' "$1" >&2; exit 1; }
note() { printf '   %s\n' "$1"; }

[ "$(id -u)" = "0" ] || die "run as root (sudo -i)."
[ -f "$ENV_FILE" ] || die "$ENV_FILE not found. Run exam/ops/setup-server.sh first."

current_ips() { { grep '^EXAM_SUPER_ADMIN_IPS=' "$ENV_FILE" || true; } | head -1 | cut -d= -f2- | tr -d ' \r'; }
set_ips() {
  [ -n "$1" ] || die "EXAM_SUPER_ADMIN_IPS cannot be empty (the API refuses to start in production)."
  if grep -q '^EXAM_SUPER_ADMIN_IPS=' "$ENV_FILE"; then
    sed -i "s|^EXAM_SUPER_ADMIN_IPS=.*|EXAM_SUPER_ADMIN_IPS=$1|" "$ENV_FILE"
  else
    printf 'EXAM_SUPER_ADMIN_IPS=%s\n' "$1" >> "$ENV_FILE"
  fi
  restart_api
  note "EXAM_SUPER_ADMIN_IPS=$1"
}
restart_api() {
  if (cd "$REPO/exam/api" && npm run --silent deploy:guard) >/dev/null 2>&1; then
    pm2 restart tieedu-exam-api --update-env >/dev/null && note "API restarted with the new list."
  else
    note "An exam is live or starts soon: NOT restarted. Later run: pm2 restart tieedu-exam-api --update-env"
  fi
}
public_ip() { curl -4 -fsS -m 5 https://ifconfig.me || true; }
valid_name() { [[ "$1" =~ ^[a-z0-9][a-z0-9-]{0,31}$ ]] || die "name: lowercase letters, digits and -, e.g. owner-laptop."; }
client_ip() { sed -n 's/^# ip=//p' "$CLIENTS/$1.conf" 2>/dev/null | head -1; }

cmd_install() {
  if [ -f "$CONF" ]; then
    note "WireGuard is already set up ($CONF)."
    systemctl is-active --quiet wg-quick@wg0 || systemctl enable --now wg-quick@wg0
    wg show wg0 | head -4
    return
  fi
  command -v wg >/dev/null && command -v qrencode >/dev/null || { apt-get update -qq && DEBIAN_FRONTEND=noninteractive apt-get install -y -qq wireguard qrencode >/dev/null; }
  IFACE="$(ip -4 route show default | awk '{print $5; exit}')"
  [ -n "$IFACE" ] || die "could not find the internet interface."
  install -d -m 700 "$WG_DIR" "$CLIENTS"
  umask 077
  SERVER_KEY="$(wg genkey)"
  printf '%s' "$SERVER_KEY" | wg pubkey > "$WG_DIR/server.pub"
  cat > "$CONF" <<EOF
# TiEEdu Exam VPN for super admins (exam/ops/vpn.sh). Peers are added by 'vpn.sh add'.
[Interface]
Address = $NET.1/24
ListenPort = $PORT
PrivateKey = $SERVER_KEY
PostUp = iptables -A FORWARD -i wg0 -j ACCEPT; iptables -A FORWARD -o wg0 -m state --state RELATED,ESTABLISHED -j ACCEPT; iptables -t nat -A POSTROUTING -s $NET.0/24 -o $IFACE -j MASQUERADE
PostDown = iptables -D FORWARD -i wg0 -j ACCEPT; iptables -D FORWARD -o wg0 -m state --state RELATED,ESTABLISHED -j ACCEPT; iptables -t nat -D POSTROUTING -s $NET.0/24 -o $IFACE -j MASQUERADE
EOF
  unset SERVER_KEY
  echo 'net.ipv4.ip_forward = 1' > /etc/sysctl.d/99-tieedu-vpn.conf
  sysctl -q -p /etc/sysctl.d/99-tieedu-vpn.conf
  if command -v ufw >/dev/null && ufw status | grep -q 'Status: active'; then
    ufw allow "$PORT/udp" >/dev/null && note "ufw: opened $PORT/udp"
  fi
  systemctl enable --now wg-quick@wg0 >/dev/null 2>&1
  note "WireGuard is running on UDP $PORT (interface $IFACE)."
  note "If Contabo's firewall is on in the customer panel, allow UDP $PORT there too."
  note "Next: bash exam/ops/vpn.sh add <name>   (one per device)"
}

cmd_add() {
  local name="${1:-}"; valid_name "$name"
  [ -f "$CONF" ] || die "run 'bash exam/ops/vpn.sh install' first."
  [ ! -f "$CLIENTS/$name.conf" ] || die "a device called $name already exists (remove it first)."
  local n ip
  for n in $(seq 2 254); do
    grep -q "^AllowedIPs = $NET.$n/32" "$CONF" || { ip="$NET.$n"; break; }
  done
  [ -n "${ip:-}" ] || die "no free VPN address left."
  local host; host="$(public_ip)"; [ -n "$host" ] || die "could not find this server's public IPv4."
  umask 077
  local key pub psk
  key="$(wg genkey)"; pub="$(printf '%s' "$key" | wg pubkey)"; psk="$(wg genpsk)"
  printf '\n# device=%s\n[Peer]\nPublicKey = %s\nPresharedKey = %s\nAllowedIPs = %s/32\n' "$name" "$pub" "$psk" "$ip" >> "$CONF"
  wg set wg0 peer "$pub" preshared-key <(printf '%s' "$psk") allowed-ips "$ip/32"
  cat > "$CLIENTS/$name.conf" <<EOF
# ip=$ip
[Interface]
PrivateKey = $key
Address = $ip/32
DNS = 1.1.1.1

[Peer]
PublicKey = $(cat "$WG_DIR/server.pub")
PresharedKey = $psk
Endpoint = $host:$PORT
AllowedIPs = 0.0.0.0/0
PersistentKeepalive = 25
EOF
  unset key psk
  printf '\n\033[1mPhone: scan this QR in the WireGuard app ("+" then "Scan from QR code").\033[0m\n'
  grep -v '^# ip=' "$CLIENTS/$name.conf" | qrencode -t ansiutf8
  printf '\n\033[1mLaptop: WireGuard app, "Add Tunnel" then "Add empty tunnel", replace everything with the lines between the dashes.\033[0m\n'
  echo '----------------------------------------'
  grep -v '^# ip=' "$CLIENTS/$name.conf"
  echo '----------------------------------------'
  printf '\033[33mThis is a key: do not paste it in chat, WhatsApp or email. Clear the screen afterwards (clear).\033[0m\n\n'
  local cur; cur="$(current_ips)"
  if [[ ",$cur," == *",$ip,"* ]]; then note "$ip is already allowed."; else set_ips "${cur:+$cur,}$ip"; fi
  note "Device $name = $ip. Turn the VPN on, open https://ifconfig.me: it should show $host. Then sign in."
}

cmd_list() {
  [ -f "$CONF" ] || die "the VPN is not installed."
  local f
  for f in "$CLIENTS"/*.conf; do [ -e "$f" ] || continue; printf '   %-24s %s\n' "$(basename "$f" .conf)" "$(client_ip "$(basename "$f" .conf)")"; done
  note "EXAM_SUPER_ADMIN_IPS=$(current_ips)"
  local pk ts
  wg show wg0 latest-handshakes | while read -r pk ts; do
    if [ "$ts" -gt 0 ]; then note "last seen $(date -d "@$ts" '+%Y-%m-%d %H:%M')  key ${pk:0:8}..."; fi
  done
}

cmd_remove() {
  local name="${1:-}"; valid_name "$name"
  [ -f "$CLIENTS/$name.conf" ] || die "no device called $name (see: bash exam/ops/vpn.sh list)."
  local ip pub
  ip="$(client_ip "$name")"
  pub="$(awk -v d="# device=$name" '$0==d{f=1;next} f&&/^PublicKey/{print $3; exit}' "$CONF")"
  [ -n "$pub" ] && wg set wg0 peer "$pub" remove
  # Drop the device's block: from its '# device=' line up to the next blank line.
  awk -v d="# device=$name" '$0==d{skip=1;next} skip&&/^$/{skip=0;next} !skip' "$CONF" > "$CONF.tmp" && mv "$CONF.tmp" "$CONF" && chmod 600 "$CONF"
  rm -f "$CLIENTS/$name.conf"
  local rest; rest="$(current_ips | tr ',' '\n' | { grep -vxF "$ip" || true; } | paste -sd, -)"
  if [ -z "$rest" ]; then note "$name removed from the VPN. Its address stays in EXAM_SUPER_ADMIN_IPS (the list cannot be empty)."; else set_ips "$rest"; fi
  note "Device $name removed."
}

cmd_lock() {
  local f ips; ips="$(for f in "$CLIENTS"/*.conf; do if [ -e "$f" ]; then sed -n 's/^# ip=//p' "$f"; fi; done | paste -sd, -)"
  [ -n "$ips" ] || die "no VPN devices yet. Add one and test signing in through it before locking."
  set_ips "$ips"
  note "Super admins can now sign in only through the VPN."
}

case "${1:-}" in
  install) cmd_install ;;
  add) cmd_add "${2:-}" ;;
  list) cmd_list ;;
  remove) cmd_remove "${2:-}" ;;
  lock) cmd_lock ;;
  *) sed -n '2,14p' "$0"; exit 1 ;;
esac
