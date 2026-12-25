# 0009 Web Audio constructor flagged as undeclared

Verified fixed · 2026-12-25 · Mimir `lint` · `X10001`

Mimir 0.1.0, Linux amd64, executable SHA-256 prefix `a33b15e866ab`.
Observed at [Table Tennis 53deced](https://github.com/sadghsbaj/table-tennis/tree/53deced)
while wiring the practice contact sounds.

## Reproduce

Run from the root after `pnpm install --frozen-lockfile`.

```sh
(
  file=$(mktemp /tmp/mimir-audio-XXXXXXXX.ts)
  trap 'unlink "$file"' EXIT
  cat > "$file" <<'TS'
const direct = new AudioContext()
const qualified = new window.AudioContext()
void direct.close()
void qualified.close()
TS
  mimir check "$file"
  mimir lint --threads 1 "$file"
  mimir lint --threads 0 "$file"
)
```

## Expected and observed

Both spellings refer to the browser constructor declared by the configured
`lib.dom.d.ts`. Check accepts both. Lint reports `X10001 no-undef` at line 1,
column 20 for `AudioContext` in both runs. The same issue occurs in a module
under `apps/web/src`. A clean verify currently requires the explicit
`new window.AudioContext(...)` spelling. No rule was disabled.

## Verification

Replayed the example on 2026-12-25 at [Table Tennis 2a86a0f](https://github.com/sadghsbaj/table-tennis/tree/2a86a0f)
with Mimir 0.1.0 on Linux amd64, executable SHA-256 prefix `ded0ed746c16`.

Check accepts both constructors.
Lint reports no undeclared globals with either `--threads 1` or `--threads 0`.
