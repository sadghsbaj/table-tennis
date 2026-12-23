# Mimir Refactoring Reference (`mimir refactor`)

AST-exact, syntax-verified, atomic multi-file refactoring for JS/TS/JSX/TSX/Svelte/Astro/CSS workspaces.

## 1. Core Safety Guarantees

- **AST-exact byte spans only (never regex):** Every rewritten specifier is extracted by Mimir's real parsers (`mimir:parser`, `svelte`, `astro`, `css_parser`) with exact quote preservation (`'...'` vs `"..."`), CSS `@import` syntax preservation (`"..."`, `url("...")`, `url(...)`), extension-style preservation, and barrel-style preservation.
- **Strict path confinement:** Rejects NUL bytes, path escapes outside `project_root` (symlink-safe), missing `<src>`, directory or symlink `<src>` (only regular files), `<src> == <dst>`, existing `<dst>` (never overwrites), and incompatible cross-dialect switches (e.g. `.ts` -> `.css`).
- **Mandatory in-memory pre-write verification:** All edits are sorted in descending byte order, overlap-checked, applied in memory, and re-parsed with Mimir's real parser before touching disk (disable only with `--no-verify`). Files with pre-existing syntax errors or any newly introduced syntax error abort with exit `1` and **0 bytes modified on disk**.
- **Atomic multi-file commit with rollback:** Creates parent directories, writes `<dst>` and all updated importers atomically (symlink-safe temp file + rename, confined to `project_root`), and removes `<src>` only after all writes succeed. Any mid-commit I/O error restores all modified files from in-memory backups, removes partial `<dst>` and newly created empty parent directories, and exits `3`.
- **Explicit honesty caveats:** Reports non-static `import(expr)` / `require(expr)`, `import.meta.glob(...)` patterns matching `<src>` or `<dst>`, and `mimir.toml` explicit entries (`entry_points`, `css_order`, `import_order`, `tsconfig`, `plugins`) referencing `<src>` as explicit warnings.

## 2. Subcommand: `mimir refactor move`

```bash
mimir refactor move <src> <dst> [--dry-run] [--no-verify] [--config <path>] [--threads <N>] [--json]
```

### Flags
| Flag | Values | Meaning |
|---|---|---|
| `--dry-run` | bool | Preview move summary and unified diffs without writing any files (exit `0`). |
| `--no-verify` | bool | Skip in-memory re-parse syntax verification before committing writes. |
| `--config <path>` | file path | Explicit `mimir.toml` path (skips upward discovery). |
| `--threads <N>` | `0..256` | Worker threads for workspace map sync (`0 = auto`). |
| `--json` | bool | Emit strict RFC 8259 minified JSONL on `stdout`. |
| `-h`, `--help` | bool | Print usage and exit `0`. |
| `--` | separator | Treat remaining arguments as positional `<src>` `<dst>`. |

### What Gets Rewritten Automatically
1. **Outgoing relative imports inside `<src>` -> `<dst>`:**
   - ES `import`, `import type`, side-effect `import "./x"`, `export { ... } from`, `export * from`, `import x = require(...)`, static `import("./x")`, `require("./x")`, TS `import("./x").T`, and CSS `@import` inside JS/TS/JSX/TSX, Svelte (`<script module>`, `<script>`, `<style>`), Astro (frontmatter, `<script>`, `<style>`), and CSS.
   - External npm packages, `node:*` builtins, virtual specifiers, and `tsconfig.paths` aliases inside `<src>` are never disturbed.
2. **Incoming imports across all workspace files pointing to `<src>`:**
   - Discovered via auto-synced `mimir map` index and verified/extracted via real AST parsing.
   - **Extension & barrel preservation:**
     - Extensionless (`./lib/tasks`) -> extensionless (`../domain/tasks/core`).
     - NodeNext ESM (`.js`/`.mjs`/`.cjs` pointing to `.ts`/`.mts`/`.cts`) -> matching `.js`/`.mjs`/`.cjs`.
     - Explicit extension (`.ts`, `.tsx`, `.svelte`, `.astro`, `.css`) -> explicit extension preserved.
     - Directory barrel (`./foo` pointing to `foo/index.ts`) -> `./new/dir` (if `<dst>` is `new/dir/index.ts`) or `./new/path`.
   - **`tsconfig.json` `paths` aliases:** Rewrites to matching updated `paths` alias if `<dst>` maps under a rule (e.g. `@lib/tasks` -> `@domain/tasks/core`), otherwise falls back cleanly to an accurate relative path.

### Dialect Compatibility Rules
- Compatible same-dialect moves: `.ts`/`.mts`/`.cts` <-> `.ts`/`.mts`/`.cts`; `.js`/`.mjs`/`.cjs` <-> `.js`/`.mjs`/`.cjs`; `.tsx` -> `.tsx`; `.jsx` -> `.jsx`; `.d.ts` -> `.d.ts`; `.svelte` -> `.svelte`; `.astro` -> `.astro`; `.css` -> `.css`.
- Cross-dialect switches (e.g. `.ts` -> `.css`, `.svelte` -> `.ts`, `.tsx` -> `.ts`) are rejected with exit `1`.

## 3. Subcommand: `mimir refactor rename`

```bash
mimir refactor rename <target> <newName> [--dry-run] [--no-verify] [--config <path>] [--threads <N>] [--json]
```

### Target Forms & Supported Kinds
- **Target forms:** `file:line[:col]`, `file#qualname`, or bare `symbol` (follows `canonical_symbol_id` through barrels; emits deterministic `disambiguate` candidates on `stderr` with exit `1` when ambiguous).
- **Supported kinds:** JS/TS functions, classes, methods, properties/fields (`this.<member>`, `this.#private`, static vs instance separated), variables, consts, types, interfaces, enums & enum members, TS namespaces & namespace members, Svelte components / `{#snippet}` / `$store` auto-subscriptions / `$props()` local bindings, Astro components, and CSS `--custom-props` (pass `--` before leading-dash bare targets like `mimir refactor rename -- --brand --accent`).
- **Safely refused:** Invalid identifiers / JS keywords, Svelte 4 `export let` public props, unsupported structural kinds (`.Module`, `.Heading`, `.Key`, `.Section`, `.Selector`, `.Keyframe`, `.Layer`), read-only/stale `.mimir/cache`, and files with pre-existing syntax errors (unless `--no-verify`).

### Shorthand, Scope Collision & Heuristic Guarantees
- **Shorthand expansion (never silently changes external keys/props):** `{ foo }` -> `{ foo: newName }`, `const { foo = d } = obj` -> `const { foo: newName = d } = obj`, Svelte `<Child {foo} />` -> `<Child foo={newName} />`, `style:color|important` -> `style:color|important={newName}`, Astro `<Card {label} />` -> `<Card label={newName} />`, `import { old as alias }` -> `import { newName as alias }`, `export { old as ext }` -> `export { newName as ext }`.
- **3-way capture-avoiding scope collision detection:** Refuses with exit `1` (0 bytes written, exact `file:line` collision reported) on same-scope redeclarations, inner-scope reference capture, outer/global shadowing, `catch` parameter / hoisted `var` collisions, duplicate export names, nested `#private` shadowing, and CSS external `var(--new)` hijacking.
- **Zero blind heuristic edits:** Unverified `heuristic` refs (e.g. untyped `obj.member` or cross-file CSS `var(--token)`) are NEVER modified silently; every one is reported explicitly under `skipped_heuristic` (`{"type":"skipped_heuristic",...}` in `--json`).
- **Pre-write verification:** Re-parses AND semantically validates (`skip_module_record = false`, `semantic.analyze`, `svelte.analyze`, `astro.analyze`) every modified buffer in memory before atomic commit + rollback.

## 4. Output Formats & Exit Codes

### Compact Output (`stdout`)
```text
move: src/lib/tasks.ts -> src/domain/tasks/core.ts
ok: rewrote 4 import(s) across 3 file(s) (verified)
  src/app.ts:1  ./lib/tasks -> ./domain/tasks/core
  src/domain/tasks/core.ts:1  ./types -> ../../lib/types
  src/lib/index.ts:1  ./tasks -> ../domain/tasks/core
warning [dynamic_import]: src/loader.ts:4: dynamic import(expr) cannot be statically rewritten; verify manually
```
Under `--dry-run`, prints `dry-run move: <src> -> <dst>`, summary, exact unified diffs (`--- a/...`, `+++ b/...`, `@@ ... @@`), and any warnings.

### JSONL Output (`--json` on `stdout`)
```json
{"type":"move","from":"src/lib/tasks.ts","to":"src/domain/tasks/core.ts","dry_run":false}
{"type":"edit","path":"src/app.ts","line":1,"old":"./lib/tasks","new":"./domain/tasks/core"}
{"type":"warning","code":"dynamic_import","path":"src/loader.ts","line":4,"message":"dynamic import(expr) cannot be statically rewritten; verify manually"}
{"type":"refactor_summary","command":"move","from":"src/lib/tasks.ts","to":"src/domain/tasks/core.ts","dry_run":false,"verified":true,"files_modified":3,"edits":4,"warnings":1}
```

### Exit Codes
| Code | Meaning |
|---|---|
| `0` | Move succeeded (or `--dry-run` preview succeeded with 0 disk writes). |
| `1` | Precondition failure (`<src>` missing, directory, `<src> == <dst>`, `<dst>` already exists, incompatible dialect switch), invalid `mimir.toml`, or pre-write syntax verification failure (0 bytes written). |
| `2` | CLI usage error, unknown subcommand/flag, missing `mimir.toml`, NUL byte in path, or `<src>`/`<dst>` escaping `project_root` (including via symlinks). |
| `3` | Map sync/DB error, internal edit invariant error, OOM, or mid-commit I/O error (with automatic rollback attempted). |
