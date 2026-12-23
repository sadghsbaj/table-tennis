# 0003 Mimir infers lazy loaders for an eager Vite glob

Verified fixed · 2026-12-23 · Mimir `check` · `T3131`

Reproduced with Mimir 0.1.0 on Linux x86-64, both the installed CLI and a
build from `f137389`. The workspace uses Vite 8.4.5 and TypeScript 7.1.2.

## Reproduce

Run in Bash from [Table Tennis at 2184289](https://github.com/sadghsbaj/table-tennis/tree/2184289)
after `pnpm install --frozen-lockfile`. No GLB files are needed. The assertion
isolates the overload issue from [0002](0002-import-meta-properties.md).

```bash
(
  set -eu
  file=$(mktemp apps/web/src/eager-glob-XXXXXXXX.ts)
  trap 'unlink "$file"' EXIT
  cat > "$file" <<'TS'
/// <reference types="vite/client" />
export const urls: Record<string, string> = (import.meta as ImportMeta).glob<string>(
  "./*.glb", { eager: true, query: "?url", import: "default" }
);
TS
  mimir check "$file"
)
```

## Expected and observed

Vite's `types/importGlob.d.ts` declares a generic overload that returns
`Record<string, M>` for `eager: true`. With `M = string` the assignment should pass.
Mimir reports `T3131` with `got="{ [key: string]: () => Promise<string> }"`.

## Verification

The reproduction passed at `8de2173` with Mimir 0.1.0 on Linux x86-64
(binary SHA-256 prefix `0114af89291a`). The same check also passed with a
second glob omitting `eager`, assigned to `Record<string, () => Promise<string>>`.
The review page now uses eager URL imports and loads only the selected model.

At `29f4cfd`, the previous binary (`c2e8d167a637`) reproduced the eager glob
error. With `0114af89291a`, the eager and lazy assignments passed with
`--threads 0` and `--threads 1`. Swapping their expected types correctly
triggered `T3131` for both assignments in both modes.
