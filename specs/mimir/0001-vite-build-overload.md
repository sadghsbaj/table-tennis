# 0001 Mimir rejects a Vite build option after a fourth Vitest import

Verified fixed · 2026-12-23 · Mimir `check` and `verify` · `T3136`

In the same workspace, `defineConfig({ build: {} })` passes alone and alongside
three identical Vitest files. Adding a fourth copy causes Mimir to reject the
unchanged Vite call. The extra files do not import the Vite config.

## Environment

- [Table Tennis at a8e34c2](https://github.com/sadghsbaj/table-tennis/tree/a8e34c2)
- Mimir 0.1.0 built from `f137389` on Linux x86-64
- Vite 8.4.5, Vitest 5.1.2, TypeScript 7.1.2, pnpm 12.25.1
- The older locally installed binary also reports 0.1.0 and passes both cases.
  Its revision is unknown.

## Reproduce

Run this Bash block from the repository root after `pnpm install --frozen-lockfile`.
Use the affected binary on `PATH` or set `MIMIR` to its absolute path. Creating
the files under `apps/web` preserves the workspace's package resolution.

```bash
(
  set -eu
  cli=${MIMIR:-mimir}
  dir=$(mktemp -d apps/web/mimir-repro-XXXXXXXX)
  trap 'rm -f "$dir"/{vite,1,2,3,4}.ts && rmdir "$dir"' EXIT

  cat > "$dir/vite.ts" <<'TS'
import { defineConfig } from "vite";
defineConfig({ build: {} });
TS
  for i in 1 2 3; do
    echo 'import { test, expect } from "vitest"; test("ok", () => expect(true).toBe(true));' > "$dir/$i.ts"
  done
  "$cli" check "$dir"
  cp "$dir/3.ts" "$dir/4.ts"
  "$cli" check "$dir"
)
```

## Expected

Both checks pass. Adding an unrelated test module should leave Vite's
`UserConfig` and the matching `defineConfig` overload available.

## Observed

```text
ok: checked 4 files (0 errors, 0 warnings)
apps/web/mimir-repro-XXXXXXXX/vite.ts:2:1-2:28 E[T3136] no_overload_matches at=37..64
```

## Project impact

Full verification fails at `apps/web/vite.config.ts:4:16` with both
`--threads 0` and `--threads 1`. Checking that file alone passes. So do the
production build, 28 unit tests and seven browser scenarios. We kept the Vite
config unchanged. To confirm a fix, run both checks above and then run
`mimir verify` across the workspace.

## Verification

Retested at `29f4cfd` with Mimir 0.1.0 on Linux x86-64. The previous binary
(SHA-256 prefix `c2e8d167a637`) reproduced `T3136` with four Vitest imports.
The installed binary (`0114af89291a`) passed with three and four imports and
passed full workspace verification with both `--threads 0` and `--threads 1`.
Changing the fourth-import case to `build: { minify: 42 }` correctly triggered
`T3136` in both modes.
