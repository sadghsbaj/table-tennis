#!/usr/bin/env bash
# Build on Fedora. The Pi only needs Node, rsync and systemd.
set -euo pipefail
cd "$(dirname "$0")"
if [[ -f .env.deploy ]]; then
  # shellcheck disable=SC1091
  source .env.deploy
fi
: "${PI_HOST:?Set PI_HOST in .env.deploy}"
[[ $PI_HOST =~ ^[a-zA-Z0-9][a-zA-Z0-9_@.-]*$ ]] || exit 2
ssh_options=(-o BatchMode=yes -o StrictHostKeyChecking=yes -o ConnectTimeout=8)
pi() {
  ssh -T "${ssh_options[@]}" "$PI_HOST" "$@"
}
case "${1:-}" in
  --rollback|--status)
    pi bash -s -- "$1" < deploy/activate.sh
    exit
    ;;
  "") ;;
  *) echo "Usage: ./deploy.sh [--rollback|--status]" >&2; exit 2 ;;
esac
[[ ${APP_ORIGIN:-} =~ ^https://[a-z0-9.-]+$ ]] || {
  echo "Set APP_ORIGIN to your public HTTPS origin in .env.deploy" >&2
  exit 2
}

mimir verify
mimir test
pnpm build
pnpm test:server

stage=$(mktemp -d)
trap 'rm -rf -- "$stage"' EXIT
cp apps/server/dist/{database,server}.cjs deploy/tabletennis.service "$stage/"
cp -r apps/web/dist "$stage/web"
printf 'APP_ORIGIN=%s\n' "$APP_ORIGIN" > "$stage/server.env"
(
  cd "$stage"
  find web server.cjs database.cjs server.env tabletennis.service -type f -print0 |
    sort -z | xargs -0 sha256sum > SHA256SUMS
)

# A unique destination keeps simultaneous or interrupted uploads isolated.
release="$(date -u +%Y%m%dT%H%M%SZ)-$(git rev-parse --short HEAD)-$RANDOM"
pi bash -s -- "$release" <<'PREPARE'
set -euo pipefail
/usr/bin/node -e 'require("node:sqlite")'
base=/srv/tabletennis
if [[ ! -d $base ]]; then
  sudo -n install -d -m 750 -o "$(id -un)" -g "$(id -gn)" "$base"
fi
mkdir -p -m 700 "$base/data" "$base/releases"
mkdir -m 700 "$base/releases/$1"
PREPARE
echo "Uploading $release"
rsync -az -e "ssh ${ssh_options[*]}" "$stage/" "$PI_HOST:/srv/tabletennis/releases/$release/"
pi bash -s -- "$release" < deploy/activate.sh
