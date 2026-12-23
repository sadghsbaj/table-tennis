# 0002 Mimir types import.meta as object

Open · 2026-12-23 · Mimir `check` · `T3137`

Reproduced with Mimir 0.1.0 on Linux x86-64, both the installed CLI and a
build from `f137389`. The workspace uses Vite 8.4.5 and TypeScript 7.1.2.

## Reproduce

Run in Bash from [Table Tennis at 2184289](https://github.com/sadghsbaj/table-tennis/tree/2184289)
after `pnpm install --frozen-lockfile`.

```bash
(
  set -eu
  file=$(mktemp apps/web/src/import-meta-XXXXXXXX.ts)
  trap 'unlink "$file"' EXIT
  cat > "$file" <<'TS'
/// <reference types="vite/client" />
export const url = import.meta.url;
export const dev = import.meta.env.DEV;
export const typed = (import.meta as ImportMeta).env.DEV;
TS
  mimir check "$file"
)
```

## Expected and observed

The URL should be a string and both DEV expressions should be booleans.
Mimir reports `T3137 property_not_exist exp="object"` on `url` and `env`.
The explicit `ImportMeta` assertion passes in the same file.

The review page needs Vite's development flag and file discovery. We use
`(import.meta as ImportMeta)` at both call sites until this is fixed.
