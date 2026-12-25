# 0010 A safe array fallback gets X15004 with the workspace defaults

Lint fix verified · 2026-12-25 · Mimir `lint` and `check`

Mimir 0.1.0, Linux amd64, executable SHA-256 prefix `a33b15e866ab`.
Reproduced at [Table Tennis 6fecf4a](https://github.com/sadghsbaj/table-tennis/tree/6fecf4a)
while testing rally contacts that may be absent.

## Reproduce

Run from the root after `pnpm install --frozen-lockfile`. The second pair
of commands selects the game package's compiler options explicitly.

```sh
(
  file=$(mktemp packages/game/src/mimir-index-XXXXXXXX.ts)
  config=$(mktemp ./mimir-index-XXXXXXXX.toml)
  trap 'unlink "$file"; unlink "$config"' EXIT
  sed 's|^tsconfig = ""|tsconfig = "packages/game/tsconfig.json"|' mimir.toml > "$config"
  cat > "$file" <<'TS'
interface Touch { point: { x: number } }
export function first(hits: Touch[]): number {
  return hits[0]?.point.x ?? 0;
}
export function other(hits: Touch[]): number {
  return hits.at(0)?.point.x ?? 0;
}
export function unsafe(hits: Touch[]): number {
  return hits[0].point.x;
}
TS
  mimir check "$file"
  mimir lint --only type-aware "$file"
  mimir check --config "$config" "$file"
  mimir lint --config "$config" --only type-aware "$file"
)
```

## Expected and observed

An empty array makes the fallback in `first` reachable. The project's
`tsconfig.base.json` sets `noUncheckedIndexedAccess` to true. With the
explicit game config, check reports `T3140` on line 9 and lint accepts
both guarded reads. With the repository default, check accepts line 9
and lint reports `X15004` on line 3, calling the fallback unreachable.

The difference in check follows the documented strict defaults for an empty
`check.tsconfig`. Those defaults omit the package's additional index checks.
The potential improvement is for lint to avoid advising removal of a real
empty-array guard in that mode, or to explain which settings it used.

Use `hits.at(0)?.point.x ?? 0` for the contact log. It works in both modes.
No lint rule or project setting changed. The clean game and web packages
also pass when checked separately with their own config files.

## Verification

Replayed the example on 2026-12-25 at [Table Tennis 2a86a0f](https://github.com/sadghsbaj/table-tennis/tree/2a86a0f)
with Mimir 0.1.0 on Linux amd64, executable SHA-256 prefix `ded0ed746c16`.

Type-aware lint accepts both guarded reads in both modes.
The workspace defaults still accept the unsafe read on line 9.
The explicit game config correctly reports T3140 there because it enables `noUncheckedIndexedAccess`.
