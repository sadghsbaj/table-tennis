# 0006 Optional object property is treated as always truthy

Verified fixed · 2026-12-25 · Mimir `lint` · `X15004`

Reproduced with Mimir 0.1.0 on Linux amd64, executable SHA-256 prefix
`e99dc0874c60`, at [Table Tennis c26be34](https://github.com/sadghsbaj/table-tennis/tree/c26be34)
while sampling rotation after an optional table contact. This case is plain
TypeScript and requires no Svelte reactivity.

## Reproduce

Run in Bash from the repository root.

```sh
(
  file=$(mktemp --suffix=.ts /tmp/mimir-optional-XXXXXX)
  trap 'unlink "$file"' EXIT
  cat > "$file" <<'TS'
interface Path { impact?: { time: number } }
export function elapsed(path: Path, seconds: number): number {
  const impact = path.impact;
  if (impact && seconds > impact.time)
    return seconds - impact.time;
  return seconds;
}
TS
  mimir check "$file"
  mimir lint --only type-aware "$file"
)
```

## Expected and observed

The type check passes. Lint reports `X15004 ts/no-unnecessary-condition`
at 4:7 with `got="always truthy condition"`. The guard is necessary.
For example, `elapsed({}, 1)` should return 1. Removing the guard would
cause a property access on undefined for a shot into the net.

## Workaround

Both an explicit `impact !== undefined` check and a required property of
type `undefined | { time: number }` pass lint. The flight preview now
returns the property explicitly on every path.

## Verification

Replayed the example on 2026-12-25 at [Table Tennis 2a86a0f](https://github.com/sadghsbaj/table-tennis/tree/2a86a0f)
with Mimir 0.1.0 on Linux amd64, executable SHA-256 prefix `ded0ed746c16`.

Check and type-aware lint accept the guarded optional property without diagnostics.
