# Mimir Typechecker Reference (`mimir check`)

## 1. Preconditions & Flags

```bash
mimir check [paths...] [--config <path>] [--threads <N>] [--json]
```

- Requires a valid `mimir.toml` containing a `[check]` section (missing config or missing `[check]` exits `2` on `stderr`).
- `--config <path>`: Explicit `mimir.toml` path (skips upward discovery).
- `--threads <N>`: Overrides `workspace.threads` for this invocation (`0..=256`, `0 = auto`).
- `--json`: Emits strict RFC 8259 JSONL diagnostics on `stdout` instead of compact lines.
- `--`: Ends flag parsing so subsequent positional paths starting with `-` are treated as file paths.

## 2. Target-Resolution Modes (Precedence Order)

1. **Positional `[paths...]` (highest precedence):**
   - Each path is resolved relative to `cwd`; any missing path fails fast with exit `2`.
   - Regular files are checked directly (deduplicated by absolute path).
   - Directories are walked honoring `[workspace].ignore` and `workspace.respect_gitignore` (not `workspace.include`), then filtered to enabled checkable dialects.
   - If `check.tsconfig` is non-empty and exists, inherits its `compilerOptions` (`paths`, `strict`, `jsx`, etc.); otherwise uses strict default compiler options (setting `jsx = Preserve` when `check.jsx = true`). Always applies `check.skip_lib_check`.
2. **`tsconfig` project mode (no positional paths, `check.tsconfig != ""`):**
   - Loads the project from `<project_root>/<check.tsconfig>`.
   - Missing `tsconfig.json` fails fast with exit `2`.
   - Applies `check.skip_lib_check` without clobbering other `tsconfig.json` compiler options.
3. **Workspace-walk mode (no positional paths, `check.tsconfig == ""`):**
   - Walks `<project_root>` using `[workspace]` (`include`, `ignore`, `respect_gitignore`).
   - Filters to enabled checkable dialects: always checks `.js`, `.mjs`, `.cjs`, `.ts`, `.mts`, `.cts`, `.d.ts`/`.d.mts`/`.d.cts`; conditionally checks `.jsx`/`.tsx` (`jsx = true`), `.svelte` (`svelte = true`), `.astro` (`astro = true`).
   - Uses strict default compiler options + `check.skip_lib_check` + `jsx = Preserve` if `check.jsx = true`.

If zero checkable files resolve, exits `0` (`ok: checked 0 files (0 errors, 0 warnings)` in compact mode; empty `stdout` in `--json`).

## 3. TypeScript Standard Library Resolution Order

Resolved once per `mimir check` run:
1. Explicit `check.lib_dir` (resolved relative to `project_root` if relative) — **fail-fast exit `2`** if missing or not a directory.
2. `<project_root>/node_modules/typescript/lib` (used automatically if directory exists).
3. Built-in ES ambient prelude (embedded fallback when neither 1 nor 2 exists).

## 4. Multi-Host Frameworks & `[[overrides]]`

- **Svelte (`check.svelte = true`):** Enables `.svelte` source discovery, embedded Svelte 5 ambient `.d.ts` prelude, rune validation on `.svelte` and `.svelte.ts`/`.svelte.js`, and scoped `<style>` unused-selector checks (`H5250`).
- **Astro (`check.astro = true`):** Enables `.astro` source discovery, embedded Astro ambient `.d.ts` prelude, frontmatter/directive checks (`H5750..H5849`), and scoped `<style>` unused-selector checks (`H5850..H5899`).
- **JSX/TSX (`check.jsx = true`):** Enables `.jsx`/`.tsx` inclusion in walks and defaults `jsx = Preserve` when no `tsconfig.json` specifies it.
- **Original host span remapping:** Type diagnostics and secondary labels produced inside lowered `.svelte` or `.astro` virtual TypeScript are remapped back to original `.svelte`/`.astro` byte spans and 1-based `line:col`. Paths inside `project_root` are formatted relative to `project_root`.
- **`[[overrides]]` evaluation:** Rules are applied in declaration order against `/`-normalized project-root-relative paths (last matching rule wins per field):
  - Controls per-file dialect inclusion (`svelte`, `astro`, `jsx`) during directory/workspace walks.
  - Controls per-file `warnings_as_errors`: matching warnings (`W`) are promoted to errors (`E`), causing exit `1`.

## 5. Exact Diagnostic Output Specification

### Clean Run (`0` diagnostics)
- **Default (compact):** `ok: checked <N> files (0 errors, 0 warnings)\n` on `stdout`, exit `0`.
- **`--json`:** empty `stdout`, exit `0`.
- **Warnings only (`error_count == 0`):** diagnostics printed on `stdout`, exit `0`.

### Compact Single-Line Format (Default)
```text
[path:]line:col[-end_line:end_col] S[!][CODE][ tag][ exp="..."][ got="..."] at=start..end[ hint="..."][ rel=...][ fix|fix?|fix!=...]
```

- **Locations:** 1-based `line:col` (UTF-16 columns); `-end_line:end_col` is omitted when `start == end`.
- **Severity `S`:** `E` (Error), `W` (Warning), `H` (Hint), `I` (Info). `!` is appended immediately after `S` when fatal (`E![CODE]`).
- **`at=start..end`:** 0-based byte offsets into the source file (`0..0` when span is empty).
- **`rel=...` (optional):** Comma-separated `name@[path:]line:col[-end_line:end_col](start..end)` (`path:` included only for cross-file labels).
- **`fix` (optional):** `fix=` (safe), `fix?=` (suggestion), `fix!=` (dangerous), followed by comma-separated `start..end:"replacement"`.
- **Escaping:** Compact quoted strings escape `\"`, `\\`, `\n`, `\r`, `\t`, and `\xHH` for control bytes `< 0x20`.

Example:
```text
src/index.ts:1:14-1:15 E[T3131] type_not_assignable exp="number" got="string" at=13..14
```

### JSONL Format (`--json`)
Strict RFC 8259 minified JSON, one object per diagnostic (`\n`-terminated). Invalid UTF-8 bytes are replaced with `\uFFFD`.

**Required keys (strict order):**
- `"f"`: `string` — file path (`""` if none).
- `"s"`: `"E" | "W" | "H" | "I"` — severity.
- `"c"`: `string` — canonical code (e.g. `"T3131"`, `""` if none).
- `"t"`: `string` — machine-readable tag slug.
- `"at"`: `[start_byte, end_byte]` — 0-based byte offsets.
- `"loc"`: `[start_line, start_col, end_line, end_col]` — 1-based UTF-16 positions.

**Optional keys (omitted when absent/empty/false):**
- `"fatal"`: `true`
- `"exp"`: `string` — expected value/type.
- `"got"`: `string` — found value/type.
- `"hint"`: `string` — concise actionable hint.
- `"rel"`: `[{"t": string, "at": [s, e], "loc": [sl, sc, el, ec], "f"?: string}, ...]` (`"f"` emitted only for cross-file labels).
- `"fix"`: `{"k": "safe" | "sug" | "danger", "e": [[start_byte, end_byte, replacement], ...]}`.

Example:
```json
{"f":"src/index.ts","s":"E","c":"T3131","t":"type_not_assignable","at":[13,14],"loc":[1,14,1,15],"exp":"number","got":"string"}
```

## 6. Diagnostic Code Domain Prefixes

| Prefix | Range | Domain |
|---|---|---|
| `L0xxx` | `0001..0999` | Lexer (JS/TS) |
| `P1xxx` | `1001..1999` | Parser (JS/TS/JSX; `P1801..` fatal limits) |
| `S2xxx` | `2001..2999` | Semantic JS |
| `T3xxx` | `3001..3999` | TypeScript syntax (`T30xx`), typechecker (`T3101..T3160`), JSX typechecker (`T3161..T3175`) |
| `R4xxx` | `4001..4999` | RegExp |
| `H5xxx` | `5000..5999` | Host/SFC frameworks — Svelte 5 (`H5000..H5299`, scoped CSS `H5250..H5299`), Astro (`H5600..H5899`, directives `H5750..H5849`, scoped CSS `H5850..H5899`) |
| `F6xxx` | `6000..6999` | Formatter (`F6001..F6006`) |
| `M7xxx` | `7001..7999` | Markup/data formats — TOML (`M7001..M7299`), JSON/JSONC (`M7300..M7499`), Markdown (`M7500..M7649`), XML (`M7650..M7699`), HTML5 (`M7700..M7849`), YAML (`M7850..M7999`) |
| `C8xxx` | `8001..8999` | Modern CSS |
| `X9xxx` | `9000..65535` | Config (`X9101..X9114`), engine (`X9001`), lint (`X10001..X18999`), custom/downstream rules (`X9000+`) |
