# Mimir Codebase Map Reference (`mimir map`)

Auto-synced, SQLite-backed structural symbol, call, reference, and dependency map for JS/TS/JSX/TSX/Svelte/Astro/CSS/HTML/Markdown/JSON/TOML/YAML/XML workspaces.

## 1. When to Use `mimir map` Instead of `grep` or Full File Reads

| Goal | Use `mimir map` (High-Signal, Low-Token) | Avoid |
|---|---|---|
| Understand repo architecture, dirs, entry points, hubs, top exports | `mimir map [path]` | `ls -R` / reading random files |
| Inspect a file's API, signatures, line ranges, and doc comments | `mimir map outline src/auth.ts` | Reading an entire 600-line file |
| Find symbols by name, camelCase words, or doc terms | `mimir map find "user config"` | Regex `grep` across noisy matches |
| Find all usages across aliased imports, barrels, Svelte/Astro tags, CSS vars | `mimir map refs src/auth.ts#verifyToken` | Text `grep` (misses aliases, hits strings/comments) |
| Trace multi-hop callers or callees (including nested local helpers) | `mimir map callers verifyToken --direction in --depth 3` | Manual recursive `grep` |
| Compute refactor blast radius, affected entry points, and affected tests | `mimir map impact src/core.ts` | Guessing which tests/entries break |
| Read a symbol's exact implementation with referenced types, callee signatures, and callers | `mimir map show src/auth.ts#verifyToken --with-types --budget 600` | Reading multiple entire files just to inspect one function |
| Rank the highest-risk / most complex functions and methods to refactor | `mimir map hotspots --sort risk --limit 20` | Manually scanning files for complex hotspots |
| Run ad-hoc architectural, graph, or FTS5 analytics | `mimir map sql "SELECT ..."` | Writing throwaway scripts |

## 2. Auto-Sync-On-Read & Cache Contract

- **Config requirement:** Discovers `mimir.toml` (or `--config <path>`). Works out-of-the-box with `[workspace]` alone; optional `[map]` customizes defaults.
- **Always indexes full `project_root`:** Invoking from a nested `cwd` or passing a `[path]` filter always syncs the full workspace index first, then scopes the query to that path.
- **Cache layout (under `[workspace].cache_dir`, default `.mimir/cache`):**
  - `<cache_dir>/map/index.v1.sqlite` (default `.mimir/cache/map/index.v1.sqlite`) — WAL-mode SQLite index (`PRAGMA user_version = 2`; auto-rebuilds transparently from v1).
  - `<cache_dir>/map/index.v1.lock` — permanent sentinel advisory lockfile.
  - `<cache_dir>/.gitignore` — auto-created with `*\n` at the cache root so all subsystem cache artifacts (`map/`, `test/`, `mutate/`, `fuzz/`, `e2e/`, `browser/`, `perf/`) stay untracked while `.mimir/` itself remains version-controlled (**never** add `.mimir/` to root `.gitignore`).
- **Sync behavior:**
  - **Zero-write fast path:** When file stats and manifests (`tsconfig.json`, `package.json`, `svelte.config.*`, `astro.config.*`) are unchanged, opens pure `READONLY` with zero disk writes.
  - **Incremental sync:** Parses only changed/added files in parallel, preserves `symbols.id` on body-only edits, re-links affected importers on export changes, and removes deleted files cleanly.
  - **Cold rebuild:** Automatic on missing DB, schema version mismatch, or `[map]`/`[workspace]` config hash change; force anytime with `mimir map rebuild`.
  - **Read-only mounts:** Falls back to `immutable=1` read-only mode when an existing clean index cannot be written (reported via `caveats: readonly_immutable=true`).
  - **`mimir map status`:** Strictly non-mutating — never creates `.mimir/cache/`, lockfile, or SQLite DB.
  - **`--no-sync`:** Strictly non-mutating — never writes DB, lockfile, or `.gitignore`. Queries the existing snapshot as-is without re-syncing stale edits, and exits `1` if the index is missing or schema-incompatible. Cannot be combined with `rebuild` (exit `2`).

## 3. Subcommands & Flags

### Shared Flags (All Subcommands)
| Flag | Values | Meaning |
|---|---|---|
| `--config <path>` | file path | Explicit `mimir.toml` path (skips upward discovery). |
| `--threads <N>` | `0..256` | Worker threads (`0 = auto`, overrides `[workspace].threads`). |
| `--json` | bool | Emit strict RFC 8259 minified JSONL on `stdout`. |
| `--no-sync` | bool | Require an existing valid index; exit `1` if missing (rejected on `rebuild`). |
| `-h`, `--help` | bool | Print crisp per-subcommand usage on `stdout` and exit `0`. |
| `--` | separator | Treat all remaining arguments as positional (for dash-prefixed paths/queries). |

### Subcommand Reference

| Command | Flags | Purpose |
|---|---|---|
| `mimir map [path]` | `--depth <N>` (`1..64`), `--limit <N>` (`1..10000`, def `20`), `--lang <lang>` | Default workspace/subtree overview: counts, dirs, entry points, architectural hubs (`in`/`out` degree), top exported symbols by exact ref count. `--lang` filters all sections consistently by dialect (`js`, `mjs`, `cjs`, `jsx`, `ts`, `mts`, `cts`, `tsx`, `d.ts`, `svelte`, `astro`, `css`, `html`, `json`, `jsonc`, `yaml`, `xml`, `md`, `toml`) in SQL before `LIMIT`; `--depth` limits `dirs:` directory depth in SQL before `LIMIT`. |
| `mimir map outline <file\|dir>` | `--exported`, `--locals`, `--kind <kind>`, `--depth <N>` (`1..64`), `--limit <N>` (`1..10000`, def `500`) | File/directory symbol outline with `L<start>-L<end>`, visibility, kind, qualname, compact signature, and first-line doc comment. `--locals` extracts non-callable block-local vars on the fly without rebuilding the workspace DB; `--depth` filters `parent_id` nesting depth in SQL before `LIMIT` (CSS `.hero` is depth 1). |
| `mimir map find <query>` | `--kind <kind>`, `--exported`, `--in <path>`, `--exact`, `--limit <N>` (`1..10000`, def `50`) | Ranked 4-tier symbol search: `exact` -> `nocase` -> `prefix` -> safe FTS5 BM25 (camelCase/snake_case/kebab-case aware; falls back to `LIKE`). |
| `mimir map refs <target>` | `--kind <ref_kind>`, `--exact-only`, `--all`, `--in <path>`, `--limit <N>` (`1..10000`, def `100`) | Incoming references to `<target>`, clearly separated into `exact:` and `heuristic:`. `--kind` and `--in` filter in SQL before `LIMIT`. `--exact-only` hides heuristic matches; `--all` includes both (cannot combine `--exact-only` + `--all`). |
| `mimir map callers <target>` | `--direction in\|out` (def `in`), `--depth <N>` (`1..10`, def `2`), `--include-heuristic`, `--limit <N>` (`1..10000`, def `100`) | Cycle-safe BFS call/reference graph (`in` = callers of `<target>`, `out` = callees of `<target>`). Exact-only by default. |
| `mimir map impact <file\|symbol>` | `--depth <N>` (`1..32`, def `10`), `--runtime-only`, `--limit <N>` (`1..10000`, def `200`) | Reverse dependency BFS listing direct dependents, transitive dependents, affected entry points, and affected tests. `--runtime-only` excludes `import type` (`is_type_only = 1`) edges. |
| `mimir map show <target>` | `--with-types`, `--with-callers`, `--budget <tokens>` (`1..1000000`) | Extract exact line-numbered source block for `<target>` (callable target headers include `cog=.. cyc=.. nest=.. params=..`; JSONL `target` includes `"cognitive"`, `"cyclomatic"`, `"max_nesting"`, `"params"`). `--with-types` appends exact definitions of referenced types/interfaces/enums/classes (degrading large classes to member outlines) and direct callee signatures; `--with-callers` appends direct exact callers. `--budget` enforces deterministic priority (1: target, 2: types, 3: callees, 4: callers; `est_tokens = (bytes + 3) / 4`) with explicit `truncated` marker when items are omitted or target is truncated at a line boundary. |
| `mimir map hotspots [path]` | `--sort risk\|cognitive\|cyclomatic\|nesting\|lines` (def `risk`), `--min-cognitive <N>`, `--lang <lang>`, `--include-tests`, `--limit <N>` (`1..10000`, def `20`) | Rank callable functions/methods by risk (`cognitive * (1 + exact_in_refs)`) or individual complexity/size metrics. Test files are excluded by default (`--include-tests` opts them in). `--min-cognitive` defaults to `1` for `risk`/`cognitive` and `0` otherwise. JSONL emits `{"type":"hotspot","file":...,"qualname":...,"kind":...,"start_line":...,"end_line":...,"lines":...,"cognitive":...,"cyclomatic":...,"max_nesting":...,"params":...,"exact_refs":...,"risk":...}`. |
| `mimir map sql "<SELECT ...>"` | `--format compact\|tsv\|json` (def `compact`), `--limit <N>` (`1..10000`, def `200`), `--timeout-ms <N>` (`1..60000`, def `3000`) | Execute a single read-only SQL/FTS5 query in a hardened SQLite sandbox (`--json` is equivalent to `--format json`). |
| `mimir map status` | shared flags | Non-mutating health/staleness report: text shows `state` (`missing`/`clean`/`stale`), generation, counts, `delta=+added/~mod/-del`, DB size, caveats; `--json` emits `exists`, `schema_ok`, `stale`, `config_changed`, `manifests_changed`, `generation`, `files`, `symbols`, `edges`, `refs`, `added`, `modified`, `deleted`, `db_size_bytes` (plus `caveats`). |
| `mimir map rebuild` | shared flags (except `--no-sync`) | Atomic full cold rebuild of `<cache_dir>/map/index.v1.sqlite` (replaces DB atomically under exclusive lock). |

### Exit Codes
| Code | Meaning |
|---|---|
| `0` | Success (including 0 matches on `find`, 0 refs/callers/dependents, or `status` on missing index). |
| `1` | Target not found, ambiguous bare target (disambiguation list printed to `stderr`), SQL denied/timeout/syntax error, `--no-sync` with missing/invalid index, or invalid `mimir.toml`. |
| `2` | CLI usage error, unknown flag, invalid flag range, missing `mimir.toml`, or path escaping `project_root`. |
| `3` | I/O error, lock failure, SQLite DB error, or OOM. |

## 4. Target Syntax, Precision & Caveats

### Target Forms (`refs`, `callers`, `impact`, `show`)
1. **`file:line` or `file:line:col`** (e.g. `src/math.ts:12` or `src/math.ts:12:17`): Resolves to the narrowest enclosing non-module symbol at that 1-based location (follows barrel re-exports to canonical symbol).
2. **`file#qualname`** (e.g. `src/auth.ts#AuthService.verify`): Resolves by exact project-relative (or `cwd`-relative) file path and `qualname`/`name`.
3. **Bare `symbol`** (e.g. `parseUserConfig` or `AuthService.verify`): Resolves uniquely if unambiguous. If multiple definitions share the name, exits `1` and writes a deterministic copy-pasteable disambiguation list to `stderr`:
   ```text
   ambiguous target; specify one of:
     src/a.ts#handle (fn L1)
     src/b.ts#handle (fn L4)
   ```
   (In `--json` mode, emits `{"type":"disambiguate","target":"src/a.ts#handle","kind":"fn","line":1}` lines on `stderr`.)
- For `impact`, a file path (`src/core.ts` or `cwd`-relative `core.ts`) is matched first; otherwise it falls back to symbol target resolution and computes impact from that symbol's defining file.

### Confidence (`exact` vs `heuristic`)
- **`exact`**: Statically resolved via AST scopes, `this.<member>` / `this.#private` inside enclosing classes, named/default/aliased/namespace imports, destructured namespace imports, `export *` / named barrel re-export chains (with cycle detection & ambiguity tracking), TypeScript dual-namespace declaration merging (`value` vs `type`), `tsconfig.json` `paths`/`extends`, Svelte 5 `<script module>` + `<Component />` tags, Astro frontmatter + component tags, and same-file CSS `var(--token)` definitions (cross-file CSS custom properties are `heuristic`).
- **`heuristic`**: Unresolved member-call or bare-name references matched by `target_name` (e.g. dynamic receiver `obj.foo()` without full type inference). Always visually and structurally separated from `exact`.

### Truncation Indicator
When `outline`, `find`, `refs`, `callers`, `impact`, `hotspots`, or `sql` caps results at `--limit <N>` (or default limit) and more matching rows exist, an explicit trailing indicator is emitted:
- Compact: `truncated: limit=<N> (...)`
- JSONL (`--json`): `{"type":"truncated","limit":<N>}`

When `show` omits context items or truncates the target due to `--budget <N>`:
- Compact: `truncated: budget=<N> tokens (...)`
- JSONL (`--json`): `{"type":"truncated","budget":<N>,"est_tokens":<M>,"omitted":<K>,"target_truncated":<bool>}` (outlined `context_type` records also carry `"is_outline":true`).

### Caveats
Every `overview`, `refs`, `callers`, `impact`, `show`, `status`, and `rebuild` output reports precision caveats when non-zero (always emitted as `{"type":"caveats",...}` in `--json` mode):
- `parse_errors`: Total syntax errors encountered across indexed files (partial AST symbols/edges are still extracted).
- `unresolved_edges`: Workspace-relative/alias edges that could not resolve to a workspace file (`node:*` builtins and npm packages are classified as `node_builtin`/`external_pkg`, NOT unresolved).
- `dynamic_imports`: Files containing computed `import(expr)` or dynamic `require(expr)`.
- `ambiguous_reexports`: Multi-star `export *` collisions where the same name is exported from multiple targets.
- `skipped_large` / `skipped_binary`: Files skipped due to `[map].max_file_size` or NUL bytes.
- `readonly_immutable`: Index opened in read-only `immutable=1` fallback mode.

### Symbol & Reference Kinds
- **Symbol `kind` values:** `module`, `fn`, `class`, `ctor`, `method`, `get`, `set`, `prop`, `var`, `const`, `type`, `iface`, `enum`, `enummem`, `ns`, `component`, `snippet`, `cssvar`, `keyframe`, `layer`, `selector`, `heading`, `element_id`, `key`, `section`, `reexport`, `export_alias`.
- **Ref `kind` values:** `call`, `read`, `write`, `type`, `value_as_type`, `extends`, `implements`, `new`, `jsx_tag`, `component_tag`, `export_ref`, `css_var_ref`.

## 5. SQLite Schema & Sandboxed `mimir map sql`

### Schema (`PRAGMA user_version = 2`)
- **`files`**: `id`, `rel_path` (UNIQUE), `dir_path`, `language`, `size_bytes`, `mtime_ns`, `ctime_ns`, `dev`, `ino`, `content_hash`, `export_hash`, `line_count`, `parse_errors`, `has_dynamic_import`, `is_entry`, `is_test`, `skipped_reason`.
- **`symbols`**: `id`, `file_id` (FK -> `files.id`), `symbol_key`, `name`, `qualname`, `kind`, `visibility` (`local`|`internal`|`exported`|`default`|`reexport`), `ns` (`value`|`type`|`any`), `export_name` (NULL if not ES-exported), `parent_id`, `canonical_symbol_id` (canonical target for re-exports), `start_line`, `start_col`, `end_line`, `end_col`, `byte_start`, `byte_end`, `signature`, `doc`, `search_tokens`, `is_async`, `is_default`, `cognitive_complexity`, `cyclomatic_complexity`, `max_nesting`, `param_count` (indexed by `idx_symbols_cognitive` on `(cognitive_complexity DESC, cyclomatic_complexity DESC) WHERE cyclomatic_complexity > 0`).
- **`edges`**: `id`, `src_file_id` (FK), `dst_file_id` (FK, NULL if external/unresolved), `kind` (`import`|`import_type`|`side_effect`|`dynamic_import`|`require`|`reexport_named`|`reexport_all`|`reexport_ns`|`css_import`|`script_src`|`link_href`|`md_link`|`tsconfig_extends`|`glob_import`), `specifier`, `imported_name`, `exported_name`, `target_kind` (`workspace_file`|`external_pkg`|`node_builtin`|`virtual`|`asset`|`unresolved`|`dynamic`), `is_type_only`, `line`, `col`.
- **`refs`**: `id`, `src_file_id` (FK), `src_symbol_id` (FK, NULL at module top-level), `dst_symbol_id` (FK, NULL if unresolved/heuristic), `edge_id` (FK), `target_name`, `target_ns` (`value`|`type`|`any`), `kind`, `confidence` (`exact`|`heuristic`), `line`, `col`.
- **`fts_symbols`**: External-content FTS5 virtual table (`content='symbols'`, `content_rowid='id'`, `tokenize='unicode61 tokenchars ''_$'''`) indexing `search_tokens` (camelCase/PascalCase/snake_case split lowercase tokens).
- **`manifests`**: `rel_path`, `kind`, `size_bytes`, `mtime_ns`, `ctime_ns`, `content_hash`.
- **`meta`**: `key`, `value` (`generation`, `config_hash`, `schema_version`, etc.).

### Read-Only Sandbox Limits
`mimir map sql` opens a dedicated read-only connection hardened with:
- `PRAGMA query_only = ON`, `PRAGMA temp_store = MEMORY`, `DEFENSIVE = ON`, `TRUSTED_SCHEMA = OFF`, `ENABLE_TRIGGER = OFF`, `ENABLE_VIEW = OFF`.
- Strict authorizer: allows only a single `SELECT` / `WITH RECURSIVE` / FTS5 `MATCH` query. Rejects `INSERT`, `UPDATE`, `DELETE`, DDL, `ATTACH`, `DETACH`, `PRAGMA`, transactions, `load_extension`, and trailing statements (`; ...`) with exit `1`.
- Hard caps: `LENGTH = 1 MiB` (blocks `zeroblob`/`printf` memory bombs), `SQL_LENGTH = 64 KiB`, `COLUMN = 64`, `EXPR_DEPTH = 100`, `COMPOUND_SELECT = 16`, `VDBE_OP = 25000`, `LIKE_PATTERN_LENGTH = 50`, `ATTACHED = 0`, progress-handler deadline (`--timeout-ms`, default `3000 ms`), and row cap (`--limit`, default `200`).

### Ready-to-Use SQL Recipes
```bash
# 1. Largest source files by line count
mimir map sql "SELECT rel_path, language, line_count FROM files ORDER BY line_count DESC LIMIT 20"

# 2. Exported symbols with zero incoming exact references (potential dead exports)
mimir map sql "SELECT f.rel_path, s.qualname, s.kind, s.start_line FROM symbols s JOIN files f ON f.id = s.file_id WHERE s.export_name IS NOT NULL AND s.kind != 'reexport' AND f.is_entry = 0 AND f.is_test = 0 AND NOT EXISTS (SELECT 1 FROM refs r WHERE r.dst_symbol_id = s.id AND r.confidence = 'exact') ORDER BY f.rel_path, s.start_line"

# 3. Direct circular file dependencies (A -> B and B -> A)
mimir map sql "SELECT DISTINCT f1.rel_path AS a, f2.rel_path AS b FROM edges e1 JOIN edges e2 ON e1.src_file_id = e2.dst_file_id AND e1.dst_file_id = e2.src_file_id JOIN files f1 ON f1.id = e1.src_file_id JOIN files f2 ON f2.id = e1.dst_file_id WHERE f1.rel_path < f2.rel_path"

# 4. Unresolved local imports
mimir map sql "SELECT f.rel_path, e.line, e.specifier FROM edges e JOIN files f ON f.id = e.src_file_id WHERE e.target_kind = 'unresolved' ORDER BY f.rel_path, e.line"

# 5. Most-used external npm packages across workspace
mimir map sql "SELECT specifier, COUNT(DISTINCT src_file_id) AS files FROM edges WHERE target_kind = 'external_pkg' GROUP BY specifier ORDER BY files DESC LIMIT 20"

# 6. FTS5 full-text symbol search with BM25 ranking (JSONL output)
mimir map sql --json "SELECT f.rel_path, s.qualname, s.kind, s.start_line FROM fts_symbols fts JOIN symbols s ON s.id = fts.rowid JOIN files f ON f.id = s.file_id WHERE fts.search_tokens MATCH '\"parse\"* \"config\"*' ORDER BY bm25(fts_symbols) ASC LIMIT 20"

# 7. Svelte/Astro component usage map
mimir map sql "SELECT sf.rel_path AS caller, df.rel_path AS component, r.line FROM refs r JOIN files sf ON sf.id = r.src_file_id JOIN symbols ds ON ds.id = r.dst_symbol_id JOIN files df ON df.id = ds.file_id WHERE r.kind = 'component_tag' ORDER BY df.rel_path, sf.rel_path"
```
