# 0005 Calling a function with a renamed parameter binding triggers T3178

Verified fixed · 2026-12-25 · Mimir `check` · `T3178`

Reproduced with Mimir 0.1.0 on Linux amd64, executable SHA-256 prefix
`e99dc0874c60`, at [Table Tennis c26be34](https://github.com/sadghsbaj/table-tennis/tree/c26be34)
while implementing table friction. Both automatic thread selection and a
single thread reproduce this.

## Reproduce

Run in Bash from the repository root.

```sh
(
  file=$(mktemp --suffix=.ts /tmp/mimir-bounce-XXXXXX)
  trap 'unlink "$file"' EXIT
  cat > "$file" <<'TS'
interface Pair { velocity: number }
function read({ velocity: v }: Pair): number {
  return v;
}
export function run(ball: Pair): number {
  return read(ball);
}
TS
  mimir check "$file"
  mimir check --threads 1 "$file"
)
```

## Expected and observed

The function has an implementation and returns its local parameter binding
`v`. The checker should accept the call. It reports `T3178 unused_binding_rename`
at 2:27 with the hint `unused binding rename in function type signature`.
This also blocked verification of the rebound function, where both renamed
bindings are used in the body.

## Workaround

Use `function read(ball: Pair): number` and destructure with
`const { velocity: v } = ball;` inside the body. This keeps the same names
and passes the check.

## Verification

Replayed the example on 2026-12-25 at [Table Tennis 2a86a0f](https://github.com/sadghsbaj/table-tennis/tree/2a86a0f)
with Mimir 0.1.0 on Linux amd64, executable SHA-256 prefix `ded0ed746c16`.

Both the default and single-thread checks accept the parameter alias.
A string passed for `velocity` still produces T3132.
