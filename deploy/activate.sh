#!/usr/bin/env bash
# Runs on the Pi via SSH. Keep the database outside both release trees.
set -euo pipefail
cd /srv/tabletennis
unit=/etc/systemd/system/tabletennis.service
exec 9>.deploy.lock
flock -w 15 9
old=$(readlink current || true)
previous=$(readlink previous || true)

healthy() {
  local pid host
  pid=$(systemctl show -p MainPID --value tabletennis.service)
  [[ $pid != 0 && $(readlink "/proc/$pid/cwd") == "$PWD/$1" ]] || return 1
  host=$(sed -n 's|^APP_ORIGIN=https://||p' "$1/server.env")
  local url=http://127.0.0.1:8021
  local probe=(curl -fs --max-time 2)
  [[ $("${probe[@]}" "$url/healthz") == ok ]] &&
    [[ $(curl -s --max-time 2 -o /dev/null -w '%{http_code}' -H "Host: $host" "$url/") == 401 ]] &&
    "${probe[@]}" -H "Host: $host" -H 'X-Auth-User: deploy-check' "$url/api/me" >/dev/null &&
    "${probe[@]}" -H "Host: $host" -H 'X-Auth-User: deploy-check' "$url/lab" | cmp -s - "$1/web/index.html"
}

case "$1" in
  --status)
    printf 'Current %s\nPrevious %s\n' "$old" "$previous"
    systemctl show tabletennis.service -p ActiveState -p NRestarts
    healthy "$old"
    grep VmRSS "/proc/$(systemctl show -p MainPID --value tabletennis.service)/status"
    exit
    ;;
  --rollback) next=$previous ;;
  *) next=releases/$1 ;;
esac

valid_release() {
  [[ $1 =~ ^releases/[0-9]{8}T[0-9]{6}Z-[0-9a-f]+-[0-9]+$ && -d $1 && ! -L $1 ]]
}
valid_release "$next" || { echo "No valid candidate release" >&2; exit 1; }
[[ -z $old ]] || valid_release "$old"
if [[ -e $unit ]] && ! grep -Fxq '# Managed by table-tennis deploy.sh' "$unit"; then
  echo "Refusing to overwrite an unmanaged unit" >&2
  exit 1
fi
if [[ -z $old && -n $(ss -ltnH 'sport = :8021') ]]; then
  echo "Port 8021 is already in use" >&2
  exit 1
fi
(
  cd "$next"
  sha256sum --strict --quiet -c SHA256SUMS
  /usr/bin/node --check server.cjs
  /usr/bin/node --check database.cjs
)
link_release() {
  ln -sfnT "$1" ".$2.next" || return 1
  mv -Tf ".$2.next" "$2"
}

activate() {
  local target=$1 i
  sed "s/@USER@/$(id -un)/g" "$target/tabletennis.service" > .unit.next || return 1
  if ! cmp -s .unit.next "$unit"; then
    sudo -n install -m 644 .unit.next "$unit" || return 1
    sudo -n systemctl daemon-reload || return 1
  fi
  link_release "$target" current || return 1
  sudo -n systemctl restart tabletennis.service || return 1
  for ((i=0; i<30; i++)); do
    if healthy "$target"; then
      echo "Healthy $target"
      return 0
    fi
    sleep 0.25
  done
  return 1
}

if ! activate "$next"; then
  echo "Activation failed for $next" >&2
  if [[ -n $old ]]; then
    echo "Restoring $old" >&2
    activate "$old" || { echo "Rollback failed" >&2; exit 2; }
  else
    sudo -n systemctl stop tabletennis.service
    unlink current
  fi
  exit 1
fi
sudo -n systemctl enable tabletennis.service
if [[ -n $old ]]; then
  link_release "$old" previous
fi
# Only retire the prior rollback copy. Never touch another upload or data.
if [[ -n $previous && $previous != "$old" && $previous != "$next" ]] && valid_release "$previous"; then
  rm -rf -- "$previous"
fi
