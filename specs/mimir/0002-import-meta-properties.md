# 0002 Mimir types import.meta as object

Verified fixed · 2026-12-23 · Mimir `check` · `T3137`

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

## Verification

The reproduction passed at `8de2173` with Mimir 0.1.0 on Linux x86-64
(binary SHA-256 prefix `0114af89291a`). The review link and file discovery
now pass `mimir verify --threads 0` without either type assertion.

At `29f4cfd`, the previous binary (`c2e8d167a637`) reproduced both errors.
With `0114af89291a`, checks passed with `--threads 0` and `--threads 1`.
Explicitly assigning the URL to a number and the DEV flag to a string
correctly triggered `T3131` for both assignments in both modes.
