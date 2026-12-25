---
name: mimir
description: >-
  High-signal reference for operating the Mimir CLI (`mimir`), `mimir.toml`,
  Mimir's TypeScript/JavaScript/JSX/TSX/Svelte/Astro typechecker, Mimir's
  19-dialect code formatter, Mimir's strict-by-default linter (99 built-in rules,
  complexity guardrails, type-aware `ts/*`, Knip `unused/*`, `arch/*` cycles/boundaries,
  `typos`), native Odin lint plugins (`.mimir/plugins/*.odin`), Mimir's auto-synced
  SQLite codebase map (`mimir map`, `mimir map hotspots`), Mimir's AST-exact atomic
  refactoring (`mimir refactor`), Mimir's unified testing, UI chaos & native Chrome-CDP
  browser platform (`mimir test`, `mimir test e2e`, `mimir test chaos`, `mimir browser`),
  and Mimir's Node/Browser performance & leak profiler (`mimir perf`), plus
  Mimir's local-first bug reporting & fix verification workflow (`mimir report`).
  Use whenever initializing, configuring, validating, checking, formatting,
  linting, testing, running E2E/chaos/browser automation, profiling performance
  or memory/DOM leaks, reporting Mimir bugs or verifying fixes, refactoring,
  querying codebase symbols/refs/callers/impact/hotspots/SQL, or writing plugins
  for `mimir`, `mimir.toml`, `mimir check`, `mimir fmt`, `mimir lint`,
  `mimir verify`, `mimir map`, `mimir refactor`, `mimir test`, `mimir browser`,
  `mimir perf`, `mimir report`, `mimir config`, `mimir validate`, `mimir init`,
  `mimir schema`, or `mimir skill`.
---

# Mimir CLI & Configuration Runbook

## 1. Core Contracts (Non-Negotiable)

- **100% explicit, fail-fast, zero silent runtime defaults:** `mimir.toml` is strictly required for `validate`, `check`, `fmt`, `lint` (except `lint --list-rules`), `verify`, `map`, and `refactor`. Every required key in an enabled section must be specified; unknown sections or keys fail immediately.
- **Modular opt-in sections:** `[workspace]` is always required. `[check]` (for `mimir check`), `[fmt]` (for `mimir fmt`), `[lint]` (with optional `[lint.complexity]`, for `mimir lint`), `[map]` (optional overrides for `mimir map`, which works out-of-the-box with `[workspace]` alone), and `[test]` (`[test.mutate]`, `[test.fuzz]`, `[test.e2e]`, `[test.e2e.chaos]` — optional; `mimir test` and `mimir browser` fall back to canonical defaults when `mimir.toml` is absent) are optional.
- **`.mimir/` is version-controlled:** Holds project assets and native Odin lint plugins (`.mimir/plugins/*.odin`, which must be explicitly listed in `[lint].plugins`; `mimir init` creates `.mimir/` with no `.gitignore` inside). **NEVER** add `.mimir/` to `.gitignore`. All generated caches (`map/`, `test/`, `mutate/`, `fuzz/`, `e2e/`, `browser/`, `perf/`, `reports/`) live under `[workspace].cache_dir` (default `.mimir/cache`), where Mimir auto-creates `<cache_dir>/.gitignore` with `*\n` to keep generated artifacts untracked.
- **AI-first deterministic output:**
  - Default `stdout`: ultra-compact single-line diagnostics, symbol/graph listings, or `ok: ...` summary.
  - Optional `--json`: strict RFC 8259 minified JSONL on `stdout` (`mimir check --json`, `mimir lint --json`, and clean `mimir fmt --check --json` emit empty `stdout` on 0 diagnostics; `mimir validate --json` emits `{"ok":true,"config":"..."}` on valid config).
  - CLI usage errors, missing config/section, plugin setup errors, ambiguous `map` target disambiguation lists, and I/O errors always write to `stderr`.
- **Implemented scope only:** Only `check`, `fmt`, `lint`, `verify`, `map`, `refactor`, `test`, `browser`, `perf`, `report`, `config`, `validate`, `init`, `schema`, `skill`, `version`, and `help` exist. Do not invent or assume unimplemented commands or config sections (`build`, `[perf]`, `[report]`).

## 2. Commands & Exit Codes

| Command | Summary |
|---|---|
| `mimir init [--force] [--template <path>]` | Validate template (`--template` -> `~/.config/mimir/mimir.toml` -> embedded default), write SHA-256 stamped `./mimir.toml`, create `.mimir/{plugins,fmt,lint}/` + stamped `.mimir/fmt/{css,import}-order.toml`. |
| `mimir config <status\|diff\|sync> [flags]` | Inspect template sync status (`status`), 4-category structural diff (`diff`), or safely upgrade/additively `--merge`/`--reset` `mimir.toml` (`sync`). |
| `mimir validate [--config <path>] [--json]` | Strictly validate `mimir.toml` and linked order files (never walks workspace or loads TS libs). |
| `mimir schema [section]` | Print strict `mimir.toml` schema (`workspace`, `check`, `fmt`, `lint`, `lint.complexity`, `map`, `test`, `test.mutate`, `test.fuzz`, `test.e2e`, `test.e2e.chaos`, `overrides`, `boundaries`, or omit for all). |
| `mimir check [paths...] [--config <path>] [--threads <N>] [--json]` | Type-check JS/TS/JSX/TSX/Svelte/Astro (`--threads`: `0..=256`, `0 = auto`; use `--` before paths starting with `-`). |
| `mimir fmt [paths...] [--check\|--write\|--diff] [--stdin <file>] [--config <path>] [--threads <N>] [--json]` | Format 19 dialects (JS/TS/JSX/TSX/Svelte/Astro/CSS/HTML/JSON/JSONC/TOML/YAML/XML/MD) with recursive embedded formatting and explicit CSS/import sorting. |
| `mimir fmt order <diff\|sync> [flags]` | Inspect missing CSS properties (`diff [--json]`) or upgrade/merge/reset managed `.mimir/fmt/*.toml` templates (`sync [--dry-run] [--merge] [--reset] [--yes]`). |
| `mimir lint [paths...] [--fix\|--fix-unsafe] [--only <parts>] [--no-type-aware] [--no-typos] [--no-unused] [--no-arch] [--list-rules] [--config <path>] [--threads <N>] [--json]` | Strict-by-default multi-language linter (99 built-in rules incl. `complexity/*`, type-aware `ts/*`, Knip `unused/*`, `arch/*`, `typos`, native Odin plugins). |
| `mimir verify [paths...] [--fix\|--fix-unsafe] [--changed] [--base <ref>] [--no-fmt] [--no-check] [--no-lint] [--config <path>] [--threads <N>] [--json]` | Unified `fmt` + `check` + `lint` pipeline with deduplicated diagnostics, ordered `--fix` (`lint --fix` -> `fmt --write` -> re-verify), and `--changed` git + `mimir map` blast-radius scoping (auto-escalates on config/manifest changes). |
| `mimir map [path\|outline\|show\|hotspots\|find\|refs\|callers\|impact\|sql\|status\|rebuild] [args] [flags]` | Auto-synced SQLite codebase map (schema v2): architecture overview, file outlines, symbol code slices (`show --with-types --budget` + complexity header), risk-ranked `hotspots`, ranked FTS5 symbol search, exact/heuristic refs, call graphs, blast-radius impact, and sandboxed read-only SQL. |
| `mimir refactor <move\|rename> [args] [--dry-run] [--no-verify] [--config <path>] [--threads <N>] [--json]` | AST-exact atomic multi-file refactoring across JS/TS/JSX/TSX/Svelte/Astro/CSS: `move <src> <dst>` rewrites outgoing/incoming imports, barrels, NodeNext extensions, CSS `@import`s, and `tsconfig.paths`; `rename <target> <newName>` renames symbols across files/barrels/shorthands with 3-way scope-collision guards and explicit `skipped_heuristic` reporting. |
| `mimir test [paths...] [--changed] [--base <ref>] [--coverage] [--coverage-provider <p>] [--filter\|-t <pat>] [--bail] [--timeout-ms <N>] [--runner <r>] [--config <path>] [--json]` | Run unit tests (default = all) with git + `mimir map` `--changed` blast-radius scoping and informative-only dual-path `--coverage` (`v8` / `istanbul` / zero-dep `mimir-v8` + read-only uncovered-export joins). Subcommands: `e2e`, `chaos`, `mutate`, `fuzz`. |
| `mimir test mutate [paths...] [--changed] [--base <ref>] [--budget <N>] [--mutators <csv>] [--workers <N>] [--timeout-ms <N>] [--timeout-factor <N>] [--include <glob>] [--exclude <glob>] [--type-check\|--no-type-check] [--cache\|--no-cache] [--dry-run] [--min-score <0..100>] [--config <path>] [--json]` | Native AST mutation testing (zero disk pollution schemata, TS type-check pre-filter, SQLite incremental cache, warm Vitest workers). Informative exit `0` by default; optional `--min-score` gating. |
| `mimir test fuzz [targets...] [--time\|--time-ms <d>] [--runs <N>] [--seed <u64>] [--timeout-ms <N>] [--allow-throws <csv>] [--loader <m>] [--stub-assets\|--no-stub-assets] [--repro <file>] [--regression] [--no-shrink] [--workers <N>] [--tsconfig <path>] [--config <path>] [--json]` | Coverage-guided property & fuzz testing (`file#export` or `*.fuzz.*`/`*.prop.*`) with V8 edge feedback, delta shrinking, hang/ReDoS & prototype-pollution oracles, and `--repro`/`--regression` crash replay. |
| `mimir test e2e [files\|dirs...] [--url <url>] [--steps <json>] [--chaos [profiles]] [--seed <u64\|0x...>] [--replay <seed\|file>] [--no-shrink] [--browser <path>] [--chrome-arg <f>] [--headed\|--headless] [--viewport <v>] [--video] [--timeout-ms <N>] [--fail-on-console-error\|--no-fail-on-console-error] [--fail-on-network-error] [--no-screenshot-on-failure] [--no-sandbox <m>] [--config <path>] [--json]` | Native Chrome-CDP declarative TOML/JSON E2E runner with managed dev-server lifecycle, isolated `BrowserContext` per scenario, Stufe A `--chaos` fault injection + shrunk `.e2e.toml` repros, failure artifacts, and strict JSONL output. |
| `mimir test chaos [url] [--seed <u64\|0x...>] [--steps <N>] [--time <dur>] [--profile <csv>] [--ignore-selector <sel>] [--replay <seed\|file>] [--no-shrink] [--viewport <v>] [--browser <path>] [--chrome-arg <f>] [--headed\|--headless] [--no-sandbox <m>] [--config <path>] [--json]` | Stufe B autonomous coverage-guided UI chaos explorer on native Chrome-CDP with `X9480..X9488` oracles, ddmin shrinking, and `.e2e.toml` repro export under `<cache_dir>/e2e/chaos-repros/`. |
| `mimir browser <start\|run\|snapshot\|inspect\|audit\|screenshot\|status\|stop> [args] [flags]` | Persistent interactive Chrome-CDP background daemon for AI agents (AF_UNIX IPC + 128-bit token + peer UID auth, shorthand actions, batch `--steps`/`--file` + `--timeout-ms`, A11y `@eN` snapshots, CSS `inspect`, layout `audit`, workspace-confined PNG/JPEG screenshots). |
| `mimir perf [run\|e2e\|list\|delete] [targets...] [flags]` | Node.js (>= 22) & Chrome-CDP performance/hotspot/leak profiler: 3-phase timing + V8 CPU/heap sampling + GC OLS leak check (`run`), Web Vitals + layout thrashing + DOM/listener/heap leaks (`e2e`), and Mann-Whitney U SQLite baselines (`<cache_dir>/perf/perf.v1.sqlite`). |
| `mimir report <config\|new\|list\|push\|sync\|inbox\|show\|resolve\|verify\|reopen\|delete> [args] [flags]` | Local-first bidirectional bug reporting & fix verification (`<cache_dir>/reports/` + global `~/.config/mimir/report.toml` via `gh` Issues or local dir) with pre-push secret scan, binary freshness checks, and local-only `--run-repro`. |
| `mimir skill [sync] [--dir <path>] [--no-odin]` | Install or update this embedded skill in `<dir>/mimir` (default `<dir>`: `.agents/skills`); also provisions `odin-modern` when no user Odin skill exists (disable with `--no-odin`). Never touches sibling skills or untracked user files. |
| `mimir version` / `-V` / `--version` | Print `mimir <version> (<os>/<arch>)`. |
| `mimir help [command]` / `-h` / `--help` | Print top-level or per-command usage and flags. |

| Exit Code | Meaning |
|---|---|
| `0` | Success (no errors; `mimir check`/`lint` may print warnings when `warnings_as_errors = false`; `mimir map find`/`refs`/`callers`/`impact` with 0 matches still exit `0`). |
| `1` | Diagnostics or query/validation errors (type/syntax/framework/lint errors, warnings when `warnings_as_errors = true`, unformatted files under `fmt --check`/`--diff`, invalid/oversized `mimir.toml`, `mimir refactor` precondition/verification failure, or `mimir map` target not found, ambiguous bare target, SQL rejected/timeout/error, or `--no-sync` with missing index). |
| `2` | CLI usage error, missing `mimir.toml`, missing `[check]`/`[fmt]`/`[lint]` section, missing target path/`tsconfig`/`lib_dir`, path escaping `project_root` in `map`/`refactor`, unsupported `--stdin` dialect, plugin setup/registration failure (`X17101..X17106`), or missing/invalid/existing template during `init`. |
| `3` | I/O or internal error (filesystem read/write failure, atomic refactor rollback on mid-commit I/O error, SQLite lock/DB error, OOM). |

## 3. Standard Agent Recipes

### New Project Setup
```bash
mimir init                    # Copies central template -> ./mimir.toml and creates ./.mimir/
mimir schema                  # Inspect exact allowed sections and required keys
# Edit mimir.toml to match project dialects (tsconfig, svelte, astro, jsx, overrides)
mimir validate                # Verify strict schema compliance (exit 0)
```

### Discovering Exact Schema Before Editing `mimir.toml`
```bash
mimir schema                  # Full schema: [workspace], [check], [fmt], [lint], [map], [[overrides]], [[boundaries]]
mimir schema lint             # Single section schema
mimir schema map              # Optional [map] section schema
mimir schema overrides        # Override table rules
mimir schema boundaries       # Declarative module import boundary rules
```

### Checking & Fixing Diagnostics
```bash
mimir check                   # Compact single-line diagnostics on stdout
mimir check src/app.ts        # Check specific file(s) or directory(s)
mimir check --json            # Machine-readable RFC 8259 JSONL on stdout
mimir check --threads 4       # Override workspace.threads for this run
```

### Formatting Code & Managing Order Templates
```bash
mimir fmt                             # Format workspace in place (with CSS/import sorting if configured)
mimir fmt --check                     # CI check: exit 1 with F6006 diagnostics if unformatted
mimir fmt --diff src/                 # Preview unified diff without modifying files
mimir fmt --stdin app.ts              # Format stdin using app.ts dialect and [[overrides]]
mimir fmt order diff [--json]         # Inspect missing standard CSS properties & template status
mimir fmt order sync [--dry-run]      # Clean 1:1 upgrade if unmodified (refuses customized files)
mimir fmt order sync --merge          # Semantically insert missing CSS properties into custom file
mimir fmt order sync --reset          # Reset managed order templates to canonical stamped defaults
```

### Linting & Auto-Fixing Code
```bash
mimir lint                            # Strict-by-default lint across workspace
mimir lint --fix                      # Apply .Safe fixes (multi-pass, cycle/syntax guarded)
mimir lint --fix-unsafe src/          # Apply .Safe + .Suggestion fixes on src/
mimir lint --only rules,type-aware    # Run subset of subsystems (rules|type-aware|typos|unused|arch|plugins)
mimir lint --list-rules               # Print compact table of all 99 built-in rules
mimir lint --json                     # Machine-readable RFC 8259 JSONL on stdout
```
- **AI Anti-Laziness Rule (`complexity/*`):** Always fix `complexity/max-cognitive` (`X13501`) and `complexity/max-nesting` (`X13502`) FIRST via early returns, guard clauses, and cohesive helper extraction. Only use `// mimir-lint-disable-next-line complexity/max-cognitive -- <reason>` for genuine state machines, parsers, or dispatchers — always with an explicit `-- <reason>`.

### Unified Verification (`mimir verify`)
```bash
mimir verify                          # Run fmt --check + check + lint with deduplicated diagnostics
mimir verify --fix                    # Apply lint --fix -> fmt --write -> re-verify final on-disk state
mimir verify --changed                # Verify git-changed files + reverse dependents via mimir map
mimir verify --changed --base main    # Include committed changes in main...HEAD + working tree
mimir verify --no-fmt --json          # Skip fmt phase; emit deduplicated JSONL + verify_summary line
```

### Exploring Codebases with `mimir map` (Prefer Over `grep` / Full-File Reads)
```bash
mimir map                                    # Repo summary, dirs, entry points, hubs, top exports
mimir map outline src/core.ts --exported     # Exported symbol signatures + line ranges (no full read)
mimir map show src/core.ts#parseConfig --with-types --budget 600  # Exact code slice + types + cog/cyc/nest/params
mimir map hotspots --sort risk --limit 20    # Rank complex functions/methods by cognitive * (1 + exact_refs)
mimir map find "user config" --in src/       # Ranked exact/prefix/FTS5 search across symbols
mimir map refs src/core.ts#parseConfig       # Exact + heuristic references (follows barrels/aliases)
mimir map callers parseConfig --depth 3      # Cycle-safe incoming call chain (use --direction out for callees)
mimir map impact src/core.ts --runtime-only  # Blast radius: direct/transitive dependents, entries, tests
mimir map sql "SELECT rel_path, line_count FROM files ORDER BY line_count DESC LIMIT 10"
mimir map status                             # Non-mutating index health & staleness check
mimir map rebuild                            # Force atomic cold rebuild of <cache_dir>/map/index.v1.sqlite
```

### Refactoring Files Safely (`mimir refactor`)
```bash
mimir refactor move src/lib/tasks.ts src/domain/tasks/core.ts --dry-run  # Preview unified diff without disk writes
mimir refactor move src/lib/tasks.ts src/domain/tasks/core.ts            # Move file + rewrite all outgoing & incoming imports atomically
mimir refactor move src/styles/tokens.css src/theme/tokens.css --json    # Move CSS + rewrite CSS/Svelte/Astro @import with JSONL output
```

### Running Tests, Coverage, Mutation, Fuzzing, E2E & Interactive Browser
```bash
mimir test                              # Run full unit test suite (Vitest / node / custom)
mimir test --changed --base main        # Run only tests impacted by git diff + mimir map blast radius
mimir test --coverage --json            # Run tests + informative coverage + uncovered exports (JSONL)
mimir test mutate --changed --budget 50 # AST mutation testing on git-changed source files (informative exit 0)
mimir test fuzz src/parse.ts#parse --time 5s --json  # Coverage-guided fuzzing with automatic shrinking
mimir test fuzz --regression            # Replay all persisted crash artifacts under <cache_dir>/fuzz/crashes/ (default .mimir/cache/fuzz/crashes/)
mimir test e2e --url http://127.0.0.1:5173 tests/e2e/login.e2e.toml
mimir test e2e --chaos tests/e2e/login.e2e.toml --seed 0x1234  # Stufe A scenario chaos + shrunk repro
mimir test chaos http://127.0.0.1:5173 --steps 50 --time 30s   # Stufe B autonomous UI chaos explorer
mimir browser start --url http://127.0.0.1:5173
mimir browser snapshot -i               # Compact A11y tree with @eN refs
mimir browser inspect "@e1" --matched --vars  # CDP CSS box/layout/cascade/vars inspection
mimir browser audit                     # Fast layout audit (overflow, 0x0, WCAG contrast, offscreen)
mimir browser run click "@e1"           # Interactive step on persistent session
mimir browser screenshot --out .mimir/cache/browser/page.png
mimir browser stop                      # Clean daemon & Chrome teardown
```

### Profiling Performance, Hotspots & Memory/DOM Leaks (`mimir perf`)
```bash
mimir perf run src/parse.ts#parse --args '["input"]' --save base     # 3-phase Node profile + SQLite baseline
mimir perf run benches/ --compare base --fail-on-regression --json   # Mann-Whitney U compare + CI gate
mimir perf e2e tests/e2e/app.e2e.toml --runs 5 --cpu --leak --json   # Web Vitals + JS CPU + DOM/heap leak loop
mimir perf list && mimir perf delete base                            # Manage saved baselines in perf.v1.sqlite
```

### Reporting Mimir Bugs & Verifying Fixes (`mimir report`)
```bash
mimir report new --title "..." --cmd "..." --code X12345 --repro "..." --expected "..." --observed "..." --workaround "..." && mimir report push
mimir report sync                    # After updating mimir: pull resolution & check binary freshness
mimir report verify <id> --run-repro # Verify fix locally (or reopen <id> --note "...") & remove workaround
```

### Upgrading `mimir.toml` Safely Across Mimir Versions
```bash
mimir config status [--json]                  # Check template status (up_to_date|clean_outdated|modified_by_user|unmanaged) & counts
mimir config diff [--json]                    # 4-category diff: missing_required, missing_optional, unknown_or_deprecated, customized
mimir config sync                             # Safe 1:1 upgrade ONLY if clean_outdated (refuses modified/unmanaged)
mimir config sync --merge --dry-run           # Preview unified diff of additive, comment-preserving merge
mimir config sync --merge --required-only     # Insert ONLY missing required keys (skip optional sections/keys)
mimir config sync --merge                     # Additively insert missing keys/sections (strictly pre-validated; preserves overrides/comments)
mimir config sync --reset [--dry-run]         # Explicitly overwrite mimir.toml with latest stamped canonical template
```

### Updating Skill After Upgrading `mimir`
```bash
mimir skill sync                      # Syncs mimir (and odin-modern if absent) into .agents/skills/
mimir skill sync --no-odin            # Syncs only mimir (skips odin-modern)
mimir skill sync --dir .claude/skills # Syncs into custom skills directory
```

## 4. Detailed References

- [Configuration & Schema Reference](./references/config.md): `mimir.toml` discovery, complete field schema (`[workspace]`, `[check]`, `[fmt]`, `[lint]`, `[lint.rules]`, `[lint.complexity]`, `[map]`, `[test]`/`[test.mutate]`/`[test.fuzz]`/`[test.e2e]`/`[test.e2e.chaos]`, `[[overrides]]`, `[[boundaries]]`), glob and `.gitignore` rules, working examples, `mimir init` template contract, `X9101..X9114` config diagnostics.
- [Codebase Map Reference](./references/map.md): `mimir map` auto-sync-on-read cache contract, all 11 commands (`[path]` overview, `outline`, `show`, `hotspots`, `find`, `refs`, `callers`, `impact`, `sql`, `status`, `rebuild`), target syntax (`file:line[:col]`, `file#qualname`, `symbol`), `exact` vs `heuristic`, `caveats`, full SQLite schema v2 (incl. complexity columns), sandbox limits, and SQL recipes.
- [Refactoring Reference](./references/refactor.md): `mimir refactor move` safety guarantees, AST-exact multi-host import/CSS/`tsconfig.paths` rewriting, pre-write syntax verification, atomic rollback, caveat warnings, compact/JSONL output, and exit codes.
- [Typechecker & Diagnostics Reference](./references/check.md): `mimir check` target-resolution modes, TS stdlib lookup order, Svelte/Astro/JSX multi-host checking & overrides, exact compact and JSONL diagnostic formats, code domain prefixes.
- [Formatter Reference](./references/fmt.md): `mimir fmt` modes/flags (`--write`, `--check`, `--diff`, `--stdin`), all 19 dialects, recursive embedded formatting, HTML whitespace modes, `mimir-fmt-ignore`, syntax-error safety, `F6001..F6006` diagnostics.
- [Linter Reference](./references/lint.md): `mimir lint` flags/exit codes, strict-by-default zero-preset model, format coverage matrix, all 99 built-in rules (`X10001..X17502`, `X12998..X12999`, `complexity/*`), `[lint.complexity]` 2-tier thresholds, AI anti-laziness rule, Knip/arch/typos/type-aware contracts, and inline suppression syntax.
- [Testing Platform Reference](./references/test.md): `mimir test` unit runner, `--changed` blast-radius scoping & escalation, dual-path informative `--coverage` (`v8`/`istanbul`/`mimir-v8` + map export joins), `mimir test mutate`, `mimir test fuzz`, UI chaos testing (`mimir test e2e --chaos`, `mimir test chaos`, `X9480..X9488`), exit codes, and `X9401..X9405` / `X9420..X9426` / `X19100..X19109` diagnostics.
- [Browser & E2E Reference](./references/browser.md): `mimir test e2e` & `mimir browser` native Chrome-CDP engine (`inspect`, `audit`, `snapshot --diff`, dynamic dev-server ports), daemon security, locator grammar, all 39 step kinds (incl. `mock.passthrough`), all 20 `expect` assertions (incl. `style` & `no_overflow`), `.e2e.toml` scenarios, screenshots/video, and `X9450..X9479` diagnostics.
- [Performance & Leak Profiling Reference](./references/perf.md): `mimir perf run` (Node.js >= 22 3-phase timing/V8 CPU+heap/GC OLS leak check), `mimir perf e2e` (Web Vitals, layout thrashing, JS CPU, DOM/EventListener/heap leak loop), Mann-Whitney U SQLite baselines (`perf.v1.sqlite`), and `X19200..X19249` diagnostics.
- [Bug Reporting & Fix Verification Reference](./references/report.md): `mimir report` local-first reporting (`<cache_dir>/reports/` + global `~/.config/mimir/report.toml` via `gh` Issues or local dir), all 11 subcommands (`config`, `new`, `list`, `push`, `sync`, `inbox`, `show`, `resolve`, `verify`, `reopen`, `delete`), binary freshness (`included_exact`/`likely_included`/`outdated`), workflows, `+++` frontmatter, secret scanning, and local-only `--run-repro` security invariants.
- [Native Odin Plugins Reference](./references/plugins.md): `.mimir/plugins/*.odin` registration & confinement (`X17101..X17106`), automatic shared-library build cache, exact C-ABI v1 structs/constants, concurrency rules, runnable example plugin, and `*_test.odin` unit-testing contract.
