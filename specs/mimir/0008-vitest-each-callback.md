# 0008 Vitest test.each callback loses its parameter type

Open · 2026-12-24 · Mimir `check` · `T3145`

Reproduced with Mimir 0.1.0 on Linux amd64, executable SHA-256 prefix
`a8bb348ea36b`, in [Table Tennis 2cce1f9](https://github.com/sadghsbaj/table-tennis/tree/2cce1f9)
while parameterising a sidespin test over both paddle faces.

## Reproduce

After `pnpm install --frozen-lockfile`, run in Bash from the repository root.

```sh
(
file=$(mktemp --suffix=.test.ts packages/game/src/mimir-each-XXXXXX)
trap 'unlink "$file"' EXIT
cat > "$file" <<'TS'
import { test, expect } from "vitest";
test.each([false, true])("flip=%s", (flip) => {
  expect(typeof flip).toBe("boolean");
});
TS
mimir check "$file"
)
```

## Expected and observed

Vitest 5.1.2 declares a scalar overload of `TestEachFunction` with
`ReadonlyArray<T>` cases and an `EachFunctionReturn<T[]>` result. The
callback receives the elements of this array through its rest parameter.
For boolean cases the first argument should be contextually typed as boolean.

The check reports `2:38-2:42 E[T3145] implicit_any_param` on `flip`.
Both test cases run successfully. Adding the explicit annotation
`(flip: boolean)` lets the same test pass the checker.
