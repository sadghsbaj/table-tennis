# 0011 Array destructuring loses undefined under noUncheckedIndexedAccess

Verified fixed · 2026-12-25 · Mimir `check` and `lint`

Mimir 0.1.0, Linux amd64, executable SHA-256 prefix
`eb9976f6bb8f`. Reproduced at [Table Tennis a75dcfd](https://github.com/sadghsbaj/table-tennis/tree/a75dcfd)
during serve contact tests. Both commands select the game package's
explicit tsconfig, which inherits `noUncheckedIndexedAccess: true`.

## Reproduce

Run from the root after `pnpm install --frozen-lockfile`.

```sh
(
  file=$(mktemp packages/game/src/mimir-destructure-XXXXXXXX.ts)
  config=$(mktemp ./mimir-index-XXXXXXXX.toml)
  trap 'unlink "$file"; unlink "$config"' EXIT
  sed 's|^tsconfig = ""|tsconfig = "packages/game/tsconfig.json"|' mimir.toml > "$config"
  cat > "$file" <<'TS'
interface Touch { kind: string }
export function first(hits: Touch[]): boolean {
  const [strike] = hits;
  return strike?.kind === "paddle";
}
export function unsafe(hits: Touch[]): string {
  const [strike] = hits;
  return strike.kind;
}
export function indexed(hits: Touch[]): string {
  return hits[0].kind;
}
TS
  mimir check --config "$config" "$file"
  mimir lint --config "$config" --only type-aware "$file"
)
```

## Expected and observed

For an empty array both reads on lines 8 and 11 throw. Check should flag
both with T3140 and lint should accept the optional chain on line 4.

Check reports T3140 only on line 11. Lint reports X15004 on line 4 and
describes the destructured value as non-nullish. The explicit config
isolates this from the workspace default in report 0010.

## Impact and workaround

A missing first contact in a serve replay could throw while inspecting
the hit kind. Keep an explicit `!strike` guard before reading the property.
Both check and lint accept that form.

## Verification

Replayed the example on 2026-12-25 at [Table Tennis 2a86a0f](https://github.com/sadghsbaj/table-tennis/tree/2a86a0f)
with Mimir 0.1.0 on Linux amd64, executable SHA-256 prefix `ded0ed746c16`.

With the explicit game config, check reports T3140 on lines 8 and 11.
Type-aware lint now accepts the guard on line 4.
