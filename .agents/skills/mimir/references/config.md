# Mimir Configuration Reference (`mimir.toml`)

## 1. Discovery & Hard Limits

- **Upward discovery:** Starting from `cwd`, walks parent directories looking for `mimir.toml`.
- **Git boundary:** Stops **after** inspecting the directory containing a `.git` entry (directory or worktree/submodule file) or the filesystem root. Never walks above a `.git` boundary.
- **Explicit override:** `--config <path>` skips discovery and loads `<path>` directly (resolved relative to `cwd` if relative).
- **Size cap:** `mimir.toml` (and `init` templates) must be `<= 1048576` bytes (1 MiB); larger files fail with `X9103`.
- **Fail-fast:** Missing `mimir.toml` exits `2`; syntax or schema errors exit `1` (`mimir validate` / `mimir check` / `mimir fmt` / `mimir lint`) or `2` (invalid template in `mimir init`).

## 2. Strict Schema Reference

Run `mimir schema [workspace|check|fmt|lint|lint.complexity|map|test|test.mutate|test.fuzz|test.e2e|test.e2e.chaos|overrides|boundaries]` anytime to inspect the active binary's exact schema.

### `[workspace]` (required)

| Key | Type | Required | Description |
|---|---|---|---|
| `include` | `glob[]` | yes | Glob patterns of workspace files to include (`[]` = all non-ignored files). |
| `ignore` | `glob[]` | yes | Glob patterns of paths/directories to exclude (`[]` allowed). |
| `cache_dir` | `string` | no | Shared project-relative cache directory (default `".mimir/cache"`) with uniform subdirs (`map/`, `test/`, `mutate/`, `fuzz/`, `e2e/`, `browser/`, `perf/`) and root `.gitignore` (`*\n`). Must stay inside `project_root` (no absolute path, no `..`, no `.git` -> `X9114`). |
| `respect_gitignore` | `bool` | yes | Honor `.gitignore` hierarchy during workspace discovery. |
| `threads` | `int[0..256]` | yes | Worker threads (`0 = auto`, max `256`). |

### `[check]` (optional, opt-in; overridable)

Required only when running `mimir check`.

| Key | Type | Required | Overridable | Description |
|---|---|---|---|---|
| `tsconfig` | `string` | yes | no | Path to `tsconfig.json` relative to project root (`""` = workspace-walk mode). |
| `lib_dir` | `string` | **no** | no | Optional custom TypeScript `lib.*.d.ts` directory (relative to project root or absolute). |
| `svelte` | `bool` | yes | yes | Enable Svelte component checking (`.svelte`, `.svelte.ts`/`.svelte.js`). |
| `astro` | `bool` | yes | yes | Enable Astro component checking (`.astro`). |
| `jsx` | `bool` | yes | yes | Enable JSX/TSX checking (`.jsx`, `.tsx`). |
| `skip_lib_check` | `bool` | yes | yes | Skip type checking of `.d.ts` declaration files. |
| `warnings_as_errors` | `bool` | yes | yes | Promote warnings to hard errors (exit `1`). |

### `[fmt]` (optional, opt-in; overridable)

Required only when running `mimir fmt`.

| Key | Type | Required | Overridable | Description |
|---|---|---|---|---|
| `line_width` | `int[40..200]` | yes | yes | Maximum line width before wrapping. |
| `indent_style` | `"space"\|"tab"` | yes | yes | Indentation character style (YAML always uses spaces). |
| `indent_width` | `int[1..8]` | yes | yes | Spaces per indent level (or tab display width). |
| `quotes` | `"double"\|"single"` | yes | yes | Preferred string quote style. |
| `semicolons` | `"always"\|"as_needed"` | yes | yes | JS/TS statement semicolon policy. |
| `trailing_commas` | `"all"\|"none"` | yes | yes | Multi-line trailing comma policy (strict JSON never emits trailing commas). |
| `html_whitespace` | `"css"\|"strict"\|"ignore"` | yes | yes | HTML/Svelte/Astro whitespace sensitivity mode. |
| `import_order` | `string` | yes | yes | Project-relative `.toml` path to import-order config (e.g. `".mimir/fmt/import-order.toml"`) or `""` to disable import sorting. |
| `css_order` | `string` | yes | yes | Project-relative `.toml` path to CSS property-order config (e.g. `".mimir/fmt/css-order.toml"`) or `""` to disable CSS property sorting. |

### `[lint]` (optional, opt-in; overridable)

Required only when running `mimir lint` (except `--list-rules`). Strict-by-default with zero presets: all 99 built-in rules are active unless overridden under `[lint.rules]`.

| Key | Type | Required | Overridable | Description |
|---|---|---|---|---|
| `type_aware` | `bool` | yes | yes | Enable type-aware lint rules (`ts/*`). |
| `typos` | `bool` | yes | yes | Enable identifier/string/comment typo checking (`typos/no-misspelling`). |
| `unused` | `bool` | yes | no | Enable project-wide Knip unused file/export/dependency analysis (`unused/*`). |
| `entry_points` | `glob[]` | yes | no | Entry-point globs exempt from `unused/*` analysis (`[]` uses automatic detection). |
| `ignore_words` | `string[]` | yes | no | Non-empty words excluded from typo checking (`[]` allowed). |
| `plugins` | `string[]` | yes | no | Explicit project-relative `.odin` custom lint plugin paths (`[]` allowed; no absolute paths, no `..`, must end in `.odin`). |
| `warnings_as_errors` | `bool` | yes | yes | Promote lint warnings to hard errors (exit `1`). |
| `rules` | `table<string, "off"\|"warn"\|"error">` | **no** | yes | Optional `[lint.rules]` per-rule or domain-glob severity overrides (e.g. `"no-explicit-any" = "off"`, `"perf/*" = "error"`, `"complexity/*" = "warn"`). |
| `complexity` | `table` | **no** | yes | Optional `[lint.complexity]` (included explicitly with canonical defaults in `templates/mimir.toml`, optional in validator; overridable via `[overrides.lint.complexity]`). Keys: `cognitive_warn` (`int[1..1000]`, def `15`), `cognitive_error` (`int[1..1000]`, def `25`), `nesting_warn` (`int[1..100]`, def `4`), `nesting_error` (`int[1..100]`, def `6`). |

### `[map]` (optional in schema; included explicitly in default `templates/mimir.toml`; not overridable)

Configuration for `mimir map`. Included explicitly with its canonical defaults in `mimir init` / `templates/mimir.toml` for transparency (and easily added to existing projects via `mimir config sync --merge`), while remaining modular/optional in the schema (`mimir map` still works out-of-the-box with `[workspace]` alone, and every key inside `[map]` falls back to its canonical default when omitted).

| Key | Type | Required | Default | Description |
|---|---|---|---|---|
| `include_locals` | `bool` | no | `false` | Index non-callable block-local variables (`const`/`let`/`var`). Callable/enclosing local helpers are always indexed for accurate `callers` chains. |
| `max_file_size` | `int[1024..67108864]` | no | `4194304` (4 MiB) | Maximum file size in bytes to index (larger files are skipped and counted in `caveats.skipped_large`). |
| `test_patterns` | `glob[]` | no | `["**/*.test.*", "**/*.spec.*", "**/__tests__/**"]` | Globs marking files with `is_test = 1` for `impact` and overview reporting. |
| `entry_points` | `glob[]` | no | `[]` | Extra entry-point globs marked with `is_entry = 1` (combined with auto-detected entry files). |

### `[test]` (optional in schema; explicit defaults in `templates/mimir.toml`; not overridable)

Unified configuration for test execution, coverage, AST mutation testing (`[test.mutate]`), property/fuzz testing (`[test.fuzz]`), and native Chrome-CDP E2E testing (`[test.e2e]`). All four tables (`[test]`, `[test.mutate]`, `[test.fuzz]`, `[test.e2e]`) are included explicitly with their canonical defaults in `templates/mimir.toml` (so `mimir init`, `mimir config diff`, and `mimir config sync --merge` surface and upgrade every setting cleanly), while remaining completely optional in the strict validator so minimal `mimir.toml` files without them continue to validate cleanly. Every omitted section or field falls back to its canonical zero-allocation default, and setting only a single nested key (e.g. `[test.e2e]\nurl = "http://127.0.0.1:4321"`) is valid with zero boilerplate.

| Key | Type | Required | Default | Description |
|---|---|---|---|---|
| `runner` | `"auto"\|"vitest"\|"node"\|"custom"` | no | `"auto"` | Test runner engine (`"custom"` requires non-empty `runner_cmd`, else `X9107`). |
| `runner_cmd` | `string[]` | conditional | `[]` | Non-empty argv command elements for custom runner (required non-empty when `runner = "custom"`). |
| `test_patterns` | `glob[]` | no | `["**/*.test.*", "**/*.spec.*", "**/__tests__/**"]` | Test file globs. |
| `timeout_ms` | `int[1000..3600000]` | no | `30000` | Default test execution timeout in milliseconds. |
| `coverage_provider` | `"auto"\|"v8"\|"istanbul"\|"mimir-v8"` | no | `"mimir-v8"` | Coverage collection engine (`"mimir-v8"` and `"auto"` both select Mimir's native zero-dep Odin AST-aware `mimir-v8` engine first; explicit `"v8"` / `"istanbul"` select `@vitest/coverage-v8` / `@vitest/coverage-istanbul` and fall back cleanly to `mimir-v8` with `X9405` if uninstalled). |
| `setup_files` | `string[]` | no | `[]` | Project-relative setup file paths (no absolute paths, no `..`, no NUL -> `X9114`). |

#### `[test.mutate]` (optional in schema; explicit defaults in `templates/mimir.toml`)

| Key | Type | Default | Description |
|---|---|---|---|
| `include` | `glob[]` | `["src/**"]` | Source globs to mutate. |
| `exclude` | `glob[]` | `["**/*.test.*", "**/*.spec.*", "**/__tests__/**", "**/*.d.ts", "**/*.config.*"]` | Globs excluded from mutation. |
| `mutators` | `string[]` (non-empty) | `["all"]` | Mutator groups (`all` plus 17 canonical families): `all`, `arithmetic`, `equality`, `logical`, `conditional`, `boolean`, `block`, `string`, `array`, `object`, `optional_chain`, `method_expr`, `assignment`, `update`, `regex`, `arrow`, `unary`, `bitwise`; optional leading `!` excludes a family (e.g. `"!block"`, `"!arrow"`, `"!unary"`, `"!bitwise"`); bare `"!"`, `"!all"`, unknown names, or sets resolving to empty fail with `X9109` (with typo hint). |
| `budget` | `int[0..100000]` | `0` | Maximum mutants to test (`0` = unlimited). |
| `timeout_ms` | `int[500..600000]` | `5000` | Base per-mutant timeout in milliseconds. |
| `timeout_factor` | `int[1..20]` | `3` | Timeout multiplier applied to dry-run duration. |
| `workers` | `int[0..64]` | `0` | Parallel mutation worker count (`0` = auto). |
| `type_check` | `bool` | `true` | Skip type-invalid mutants using Mimir's typechecker. |
| `cache` | `bool` | `true` | Reuse incremental mutation test cache. |
| `dry_run_timeout_ms` | `int[5000..600000]` | `60000` | Baseline dry-run timeout in milliseconds. |

#### `[test.fuzz]` (optional in schema; explicit defaults in `templates/mimir.toml`)

| Key | Type | Default | Description |
|---|---|---|---|
| `patterns` | `glob[]` | `["**/*.fuzz.*", "**/*.prop.*"]` | Fuzz and property test file globs. |
| `default_time_ms` | `int[100..3600000]` | `5000` | Default fuzzing time budget per target in milliseconds. |
| `default_runs` | `int[0..10000000]` | `5000` | Default max iterations per target (`0` = time-bound only). |
| `timeout_ms` | `int[50..60000]` | `250` | Per-input hang timeout in milliseconds. |
| `allow_throws` | `string` (non-empty) | `"custom"` | `"custom"\|"none"\|"error"\|"all"` or comma-separated JS Error class identifiers. |
| `loader` | `"auto"\|"native"\|"tsx"\|"esbuild"` | `"auto"` | Module loader for TypeScript/JS fuzz targets. |
| `stub_assets` | `bool` | `false` | Stub CSS and static asset imports during fuzzing. |

#### `[test.e2e]` (optional in schema; explicit defaults in `templates/mimir.toml` — native Chrome-CDP)

| Key | Type | Default | Description |
|---|---|---|---|
| `dir` | `string` | `"tests/e2e"` | Project-relative E2E spec directory (no absolute path, no `..`, no NUL -> `X9114`). |
| `pattern` | `glob[]` | `["**/*.e2e.toml"]` | E2E spec file globs (disk scenarios are `.e2e.toml`-only; inline JSON remains supported via `--steps`). |
| `url` | `string` | `"http://127.0.0.1:5173"` | Base `http://`/`https://` URL, `"auto"` (stdout/stderr URL auto-detection), or template with `{port}` (e.g. `"http://127.0.0.1:{port}"`). |
| `start_command` | `string[]` | `[]` | Argv command array to spawn the app server (non-empty elements; `{port}` tokens reserve a free loopback port and set `MIMIR_E2E_PORT`). |
| `ready_path` | `string` | `"/"` | Server readiness check path (must start with `/`). |
| `ready_contains` | `string` | `""` | Optional substring required in HTTP response body of `ready_path` (guards `reuse_existing_server` against foreign apps on the same port). |
| `ready_url_pattern` | `string` | `""` | Optional regex (validated via `mimir:regex`) to extract a dynamic loopback base URL from dev-server stdout/stderr (capture group 1 or full match). |
| `ready_timeout_ms` | `int[500..300000]` | `30000` | Server readiness timeout in milliseconds. |
| `reuse_existing_server` | `bool` | `false` | Reuse an already listening static-URL server (never reused when `{port}` or `url = "auto"` is active; fails closed if `ready_contains` does not match). |
| `browser` | `string` | `""` | Chrome/Chromium binary path (`""` = auto-detect). |
| `chrome_args` | `string[]` | `[]` | Extra Chrome CLI flags passed directly to `exec` (e.g. `["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"]`). Must start with `-`; rejects Mimir-managed flags (`--remote-debugging-port`, `--remote-debugging-pipe`, `--remote-debugging-address`, `--user-data-dir`, `--headless`). Automatically omits default `--disable-gpu` when GL/ANGLE/WebGL/GPU flags are present. |
| `headless` | `bool` | `true` | Launch browser in headless mode. |
| `no_sandbox` | `"auto"\|"always"\|"never"` | `"auto"` | Chromium `--no-sandbox` policy. |
| `viewport` | `string` | `"1280x720"` | Preset `"desktop"\|"laptop"\|"tablet"\|"mobile"` or `"<W>x<H>"` (`1..=16384`). |
| `testid_attr` | `string` | `"data-testid"` | Non-empty HTML test-ID attribute name. |
| `action_timeout_ms` | `int[100..120000]` | `5000` | Default CDP action timeout in milliseconds. |
| `expect_timeout_ms` | `int[100..120000]` | `5000` | Assertion retry timeout in milliseconds. |
| `navigation_timeout_ms` | `int[500..300000]` | `30000` | Page navigation timeout in milliseconds. |
| `launch_timeout_ms` | `int[1000..120000]` | `15000` | Browser launch / CDP handshake timeout in milliseconds. |
| `fail_on_console_error` | `bool` | `true` | Fail E2E run on `console.error` / uncaught page errors. |
| `fail_on_network_error` | `bool` | `false` | Fail E2E run on failed network responses. |
| `ignore_console_errors` | `string[]` | `[]` | Non-empty substring or `*` glob patterns ignored when checking console errors / uncaught exceptions. |
| `ignore_network_urls` | `string[]` | `[]` | Non-empty substring or `*` glob patterns ignored when checking failed / 4xx+ network request URLs (e.g. `["/favicon.ico", "analytics.example.com"]`). |
| `screenshot_on_failure` | `bool` | `true` | Capture failure screenshot artifact. |
| `max_runs` | `int[1..500]` | `20` | Maximum retained E2E artifact run directories. |
| `idle_timeout_s` | `int[30..86400]` | `900` | Persistent browser daemon idle shutdown timeout in seconds. |

#### `[test.e2e.chaos]` (included explicitly in `templates/mimir.toml`; optional in validator)

UI chaos testing defaults for `mimir test e2e --chaos` and `mimir test chaos` (included explicitly in `templates/mimir.toml` for discoverability and upgradeable via `mimir config sync --merge`, while remaining optional in the strict validator). Note: `mimir perf` requires **no** `[perf]` config section (it stores baselines under `[workspace].cache_dir` and reuses `[test.e2e]` for `mimir perf e2e`).

| Key | Type | Default | Description |
|---|---|---|---|
| `profiles` | `string[]` | `["double-click", "network-race", "interrupt", "input-edge"]` | Non-empty list of chaos profiles (`double-click`, `network-race`, `network-503`, `interrupt`, `input-edge`). |
| `steps` | `int[1..500]` | `40` | Default max steps for autonomous `mimir test chaos`. |
| `hold_ms` | `int[50..10000]` | `600` | Network-race hold window in milliseconds. |
| `duplicate_post` | `"off"\|"warn"\|"error"` | `"error"` | Duplicate mutating `POST`/`PUT`/`PATCH` (`X9483`) oracle severity policy. |
| `duplicate_post_window_ms` | `int[10..5000]` | `1000` | Sliding window in milliseconds for duplicate-POST detection. |
| `ignore_selectors` | `string[]` | `[]` | CSS selectors skipped by autonomous chaos exploration. |
| `ignore_duplicate_post_urls` | `string[]` | `[]` | Substring or `*` glob URL patterns exempt from `X9483` duplicate-POST checks. |

### `[[overrides]]` (optional array of tables)

Evaluated in declaration order against `/`-normalized project-root-relative paths; later matching rules win per overridden field.

| Key | Type | Required | Description |
|---|---|---|---|
| `files` | `glob[]` | yes (non-empty) | File globs this override applies to. |
| `[overrides.check]` | table | no | Any subset of `svelte`, `astro`, `jsx`, `skip_lib_check`, `warnings_as_errors`. Setting `tsconfig` or `lib_dir` here fails with `X9111`. |
| `[overrides.fmt]` | table | no | Any subset of `line_width`, `indent_style`, `indent_width`, `quotes`, `semicolons`, `trailing_commas`, `html_whitespace`, `import_order`, `css_order` (set `""` to disable sorting on matching files). |
| `[overrides.lint]` | table | no | Any subset of `type_aware`, `typos`, `warnings_as_errors`, `[overrides.lint.rules]`, and `[overrides.lint.complexity]` (`cognitive_warn`, `cognitive_error`, `nesting_warn`, `nesting_error`). Setting project-wide keys `unused`, `plugins`, `entry_points`, or `ignore_words` here fails with `X9111`. |

### `[[boundaries]]` (optional array of tables; not overridable)

Declarative architecture layer boundaries enforced by `arch/no-boundary-violation` (`X17502`) during `mimir lint`. Evaluated in declaration order against resolved workspace-internal import edges (`src_rel -> dst_rel`, `src_rel != dst_rel`). Preserved verbatim by `mimir config sync --merge`.

| Key | Type | Required | Description |
|---|---|---|---|
| `name` | `string` | no (non-empty) | Optional label displayed in diagnostics (defaults to `boundaries[i]`). |
| `from` | `glob[]` | yes (non-empty) | Source workspace file globs to which this boundary applies. |
| `deny` | `glob[]` | conditional (non-empty) | Forbidden target workspace file globs (at least one of `deny` or `allow` is required; `deny` takes precedence over `allow` and same-layer `from`). |
| `allow` | `glob[]` | conditional (non-empty) | Allowed target workspace file globs. Resolved workspace-internal imports from `from` must match `allow` OR `from` itself (same-layer imports matching `from` are implicitly allowed unless explicitly listed in `deny`; note that a broad wildcard such as `from = ["src/features/*/**"]` treats all matched feature directories as one layer — declare one rule per feature when isolating sibling features). External packages and Node built-ins are outside workspace-internal edges. |
| `ignore_type_only` | `bool` | no (default `true`) | When `true`, `import type` / `export type` / `import("./x").T` edges are exempt; set `false` to enforce boundaries on type-only imports too. |

```toml
[[boundaries]]
name = "ui-no-db"
from = ["src/ui/**"]
deny = ["src/db/**"]

[[boundaries]]
name = "domain-isolated"
from = ["src/domain/**"]
allow = ["src/shared/**"]
ignore_type_only = false
```

## 3. Glob & `.gitignore` Semantics

### Glob Syntax (`include`, `ignore`, `overrides.files`)
Non-backtracking (zero ReDoS) matching over `/`-normalized relative paths:
- `*`: matches any characters within a single path segment (never `/`).
- `**`: matches zero or more path segments (`dist/**`, `**/generated/**`).
- `?`: matches any single character within a segment.
- `\x`: escapes literal character `x`.
- Character classes: `[abc]`, `[!abc]` / `[^abc]` (negated), `[a-z]` (ordered range `lo <= hi`, non-empty).
- Brace alternation: `{a,b}` with **max nesting depth `4`** and **max `64` expansions**.
- Invalid globs (empty, NUL byte, dangling `\`, unclosed `[` or `{`, unmatched `]` or `}`, inverted range `[z-a]`, depth `> 4`) fail validation with `X9110`.

### `.gitignore` Rules (`respect_gitignore = true`)
- Leading `#` comments and blank lines are ignored; unescaped trailing spaces are trimmed (`\ ` preserved).
- Leading `!` negates a prior rule (per `gitignore(5)`, files inside an excluded directory stay excluded).
- Trailing unescaped `/` matches directories only.
- Leading or middle `/` anchors the pattern to that `.gitignore`'s directory; patterns with no `/` match the path basename at any depth.
- Nested `.gitignore` files stack hierarchically (deeper rules override parent rules); `{` and `}` are literal in `.gitignore`.

## 4. Working `mimir.toml` Examples

### Workspace-Only (No `[check]`)
```toml
[workspace]
include = ["src/**"]
ignore = [".git/**", "node_modules/**", "dist/**"]
respect_gitignore = true
threads = 0
```

### Standard TypeScript + Svelte/Astro with `[[overrides]]`
```toml
[workspace]
include = ["src/**"]
ignore = [".git/**", "node_modules/**", "dist/**", "build/**"]
respect_gitignore = true
threads = 0

[check]
tsconfig = "tsconfig.json"
svelte = true
astro = true
jsx = true
skip_lib_check = true
warnings_as_errors = false

[fmt]
line_width = 100
indent_style = "space"
indent_width = 2
quotes = "double"
semicolons = "always"
trailing_commas = "all"
html_whitespace = "css"
import_order = ".mimir/fmt/import-order.toml"
css_order = ".mimir/fmt/css-order.toml"

[lint]
type_aware = true
typos = true
unused = true
entry_points = []
ignore_words = []
plugins = []
warnings_as_errors = false

[lint.rules]
"no-explicit-any" = "warn"

[[overrides]]
files = ["src/core/**"]
[overrides.check]
warnings_as_errors = true
[overrides.lint]
warnings_as_errors = true

[[overrides]]
files = ["**/*.test.ts"]
[overrides.lint.rules]
"no-unused-vars" = "off"

[[overrides]]
files = ["**/*.md"]
[overrides.fmt]
line_width = 80
```

### Workspace-Walk Mode (`tsconfig = ""`)
```toml
[workspace]
include = ["src/**/*.{ts,tsx,svelte}"]
ignore = [".git/**", "node_modules/**", "dist/**"]
respect_gitignore = true
threads = 0

[check]
tsconfig = ""
svelte = true
astro = false
jsx = true
skip_lib_check = true
warnings_as_errors = false
```

## 5. Central Template & `mimir init` Contract

- **Template lookup order:**
  1. Explicit `--template <path>` (resolved relative to `cwd` if relative; fail-fast if missing or invalid).
  2. `$XDG_CONFIG_HOME/mimir/mimir.toml` (if `XDG_CONFIG_HOME` is set and non-empty and the file exists; fail-fast if invalid).
  3. `$HOME/.config/mimir/mimir.toml` (if `HOME` is set and non-empty and the file exists; fail-fast if invalid).
  4. Compile-time embedded canonical `templates/mimir.toml` fallback (standalone zero-setup mode; prints `(source: embedded)`).
- **Pre-copy validation:** Template bytes are parsed and strictly validated **before** writing anything. An invalid template exits `2` with diagnostics on `stderr` and creates neither `mimir.toml` nor `.mimir/`.
- **Overwrite guard:** Refuses to overwrite an existing `./mimir.toml` unless `--force` is passed (exit `2`). Existing `.mimir/fmt/*.toml` files are also preserved unless `--force` is passed.
- **Artifacts created:**
  - `./mimir.toml` (validated and stamped with `# mimir-template-sha256: <hex>` so `mimir config status`/`sync` detect clean 1:1 upgrades)
  - `./.mimir/` with **no `.gitignore` inside** (keep `.mimir/` tracked in git) and subdirectories:
    - `.mimir/plugins/` — native Odin lint plugins
    - `.mimir/fmt/` — `css-order.toml` and `import-order.toml` sourced from `$XDG_CONFIG_HOME/mimir/fmt/` (or `$HOME/.config/mimir/fmt/`) with fallback to embedded canonical templates, stamped with `# mimir-template-sha256: <hex>`
    - `.mimir/lint/` — project lint assets

## 6. Inspecting & Upgrading `mimir.toml` (`mimir config`)

Template resolution order for `mimir config`: explicit `--template <path>` -> `$XDG_CONFIG_HOME/mimir/mimir.toml` / `$HOME/.config/mimir/mimir.toml` -> compile-time embedded `templates/mimir.toml` (zero dependency on `make install`).

- **`mimir config status [--config <path>] [--template <path>] [--json]`:**
  - Reports managed template state (`up_to_date`, `clean_outdated`, `modified_by_user`, `unmanaged`), strict validity (`valid`), and counts (`missing_required`, `missing_optional`, `unknown`, `customized`).
  - Exits `0` when valid with `missing_required == 0 && unknown == 0`; exits `1` otherwise; exits `2` on usage/missing file.
- **`mimir config diff [--config <path>] [--template <path>] [--json]`:**
  - Semantically diffs `mimir.toml` against the canonical template + `schema.odin` into 4 deterministic categories: `missing_required`, `missing_optional`, `unknown_or_deprecated`, and `customized` (informational, including `[[overrides]]` and `[[boundaries]]`).
  - `--json` emits strict RFC 8259 JSONL (`type:"status"` followed by `type:"diff"` records).
  - Exits `0` when `missing_required == 0 && missing_optional == 0 && unknown == 0`; exits `1` when actionable differences exist; exits `2` on usage/missing file.
- **`mimir config sync [--merge] [--required-only] [--dry-run] [--reset] [--config <path>] [--template <path>] [--json]`:**
  - Default (no `--merge`, no `--reset`): `up_to_date` exits `0`; `clean_outdated` performs a clean 1:1 stamped upgrade; `modified_by_user`/`unmanaged` refuses to overwrite (exit `1`).
  - `--merge`: strictly additive, comment-preserving targeted insertion using parsed TOML byte spans. Never modifies, reorders, or deletes existing values, comments, blank lines, `[[overrides]]`, or `[[boundaries]]` (inserts missing sections before the first `[[overrides]]` or `[[boundaries]]`). Runs strict in-memory validation before touching disk; refuses to write on validation errors (exit `1`).
  - `--required-only` (requires `--merge`): inserts only `missing_required` keys (and `[workspace]` if missing); skips optional sections/keys.
  - `--dry-run`: prints unified diff preview (or JSONL with `"diff"`) without writing to disk.
  - `--reset` (mutually exclusive with `--merge`/`--required-only`): explicitly overwrites `mimir.toml` with the latest stamped canonical template.

## 7. Config Diagnostic Codes (`X9101..X9114`, `X9201`)

TOML syntax errors emit `M7001..M7299`. Schema and loader errors emit `X9101..X9114`:

| Code | Tag | Meaning |
|---|---|---|
| `X9101` | `config.not_found` | `mimir.toml` not found (discovery or explicit `--config`). |
| `X9102` | `config.io_error` | Failed to stat, read, or write config/template/directory. |
| `X9103` | `config.too_large` | File exceeds 1 MiB (`1048576` bytes) limit. |
| `X9104` | `config.unknown_section` | Unknown top-level section (expected `workspace`, `check`, `fmt`, `lint`, `map`, `test`, `overrides`, `boundaries`). |
| `X9105` | `config.unknown_key` | Unknown key inside `[workspace]`, `[check]`, `[fmt]`, `[lint]`, `[lint.complexity]`, `[map]`, `[test]`, `[test.mutate]`, `[test.fuzz]`, `[test.e2e]`, `[test.e2e.chaos]`, `[[overrides]]`, `[overrides.check]`, `[overrides.fmt]`, `[overrides.lint]`, `[overrides.lint.complexity]`, or `[[boundaries]]`. |
| `X9106` | `config.missing_section` | Required `[workspace]` section missing. |
| `X9107` | `config.missing_key` | Required key missing in a section, override entry, boundary entry (`from`, or neither `deny` nor `allow`), or `[test]` (`runner = "custom"` requires non-empty `runner_cmd`). |
| `X9108` | `config.type_mismatch` | Value has wrong TOML type (e.g. string instead of bool/int/table/array). |
| `X9109` | `config.value_out_of_range` | Numeric value out of range, invalid enum/mutator/viewport/URL/ready_path/testid_attr/allow_throws, or empty string where non-empty is required. |
| `X9110` | `config.invalid_glob` | Malformed glob pattern in `include`, `ignore`, `lint.entry_points`, `map.*`, `test.*`, `overrides.files`, or `boundaries.{from,deny,allow}`. |
| `X9111` | `config.invalid_override` / `config.invalid_boundary` | Non-table override/boundary entry, empty `overrides.files` or `boundaries.{from,deny,allow}`, or non-overridable key (`tsconfig`, `lib_dir`, `unused`, `plugins`, `entry_points`, `ignore_words`, `map`, `test`, `boundaries`). |
| `X9112` | `config.template_not_found` / `config.template_error` | Missing or invalid template path during `mimir init`. |
| `X9113` | `config.already_exists` | `./mimir.toml` already exists without `--force`. |
| `X9114` | `config.invalid_path` | Invalid project-relative path in `[workspace].cache_dir`, `[lint].plugins` (must end in `.odin`), `[test].setup_files`, `[test.e2e].dir`, `[test.e2e].browser` (NUL), or `[fmt]` / `[overrides.fmt]` `import_order`/`css_order`. |
| `X9201` | `fmt.css_order_outdated` | Non-fatal `stderr` notice emitted by `mimir fmt` and `mimir validate` when configured `css_order` omits standard CSS properties (run `mimir fmt order diff` or `mimir fmt order sync`). |

**Typo suggestions (`X9104` / `X9105`):** Unknown section or key names within case-insensitive Levenshtein distance `<= 2` of a valid key emit `hint="Did you mean \"<key>\"?"` plus a suggestion `Fix_Edit` (`fix?=start..end:"<key>"` in compact mode; `"fix":{"k":"sug","e":[[start,end,"<key>"]]}` in `--json`).
