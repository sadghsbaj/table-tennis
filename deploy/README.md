# Deploy the private server

Build on Fedora with the workspace toolchain and Mimir. The target needs
Node.js 24 at `/usr/bin/node`, Bash, systemd, curl, rsync and SSH access
with a verified host key. The deployment account owns `/srv/tabletennis`
and runs the service. Setup and restarts use non-interactive sudo.

## On Fedora

Install the frozen workspace dependencies. Create a local `.env.deploy`
at the repository root with the SSH target and the exact browser origin.
Leave off the trailing slash. This file stays out of Git.

```sh
PI_HOST=deploy@pi
APP_ORIGIN=https://tabletennis.example.org
```

```sh
./deploy.sh
./deploy.sh --status
./deploy.sh --rollback
```

The first command also deploys updates. It runs Mimir verification and unit
tests, builds the browser and server bundles, and runs an HTTP, SQLite and
WebSocket test on a random loopback port. To repeat the local check alone,
run `pnpm build && pnpm test:server`. For manual testing, export
`APP_ORIGIN` and an absolute `DATA_DIR` outside the build and run
`pnpm start` behind a local proxy. For anonymous local play use `pnpm dev`.

## On the Pi

Each upload has its own directory under `/srv/tabletennis/releases`. The
Pi verifies SHA-256 checksums before activation. It needs no dependency
install or compiler. The first deployment installs and enables
`tabletennis.service`. A restart interrupts active matches, so deploy between
games. The service listens only on `127.0.0.1:8021`.

Activation switches `current` atomically and checks the process directory,
local health, rejection of anonymous requests, a profile read and the actual
lab HTML. Failure restores the previous build when available. A successful
update keeps one `previous` build for manual rollback. Inspect failures with
`journalctl -u tabletennis.service`. A rollback switches code and assets.
It preserves the live database, so schema changes must remain compatible
with the preceding release.

## Reverse proxy and data

Deployment leaves proxy and authentication configuration unchanged. Register
the subdomain as a protected proxy in the infrastructure manifest, validate
the manifest and review the diff before applying it.

```json
{ "subdomain": "tabletennis", "type": "proxy", "port": 8021, "groups": ["admin", "freunde", "familie"] }
```

Keep the entire origin behind the same login check, including assets and
`/online`, `/online/play` and `/lab/socket`. The proxy must preserve the
public Host, enforce membership in an allowed group and replace
`X-Auth-User` and `X-Auth-Name` with the verified account ID and display
name on every upgrade. The service trusts local proxy requests.
Only a loopback Host may read `GET /healthz` without an account.

`GET /api/me` returns the current character key or null.
`PUT /api/me/character` accepts a same-origin JSON body such as
`{"character":"player-one"}`. Keys contain 1 to 32 lowercase letters,
digits or hyphens, starting with a letter or digit. The endpoint stores a
preference only. Character selection in the UI is separate work.

A single worker owns `/srv/tabletennis/data/tabletennis.sqlite` in WAL
mode. Use a SQLite-aware backup for this directory. The game loop never
waits on the database.
