# Mimir Formatter Reference (`mimir fmt`)

## 1. Preconditions, Modes & Flags

```bash
mimir fmt [paths...] [--check] [--write] [--diff] [--stdin <filename>] [--config <path>] [--threads <N>] [--json]
mimir fmt order diff [--json] [--config <path>]
mimir fmt order sync [--dry-run] [--merge] [--reset] [--yes] [--config <path>]
```

- Requires a valid `mimir.toml` containing a `[fmt]` section (missing config or missing `[fmt]` exits `2` on `stderr`).
- **Execution modes (mutually exclusive — combining any two exits `2`):**
  - `--write` (default when omitted): formats changed files in place, skipping unchanged files so `mtime` is preserved. Prints `ok: formatted <N> files (<C> changed, <U> unchanged)` (omitted with `--json`).
  - `--check`: never writes disk. Emits `F6006` (`fmt.not_formatted`) for each unformatted file (plus any parse errors) and exits `1`; prints `ok: checked <N> files (all formatted)` (omitted with `--json`) and exits `0` when all files are already formatted.
  - `--diff`: never writes disk. Emits line-level unified diff (`--- a/<path>`, `+++ b/<path>`, `@@ ... @@`) for each changed file and exits `1`; exits `0` when no files changed.
- **Input & control flags:**
  - `--stdin <filename>`: reads source from `stdin`, infers dialect and `[[overrides]]` from `<filename>` (cannot be combined with positional `[paths...]`; unsupported extension exits `2`). In default/`--write` mode, writes formatted output to `stdout`; honors `--check` and `--diff`.
  - `--config <path>`: explicit `mimir.toml` path (skips upward discovery).
  - `--threads <N>`: worker threads (`0..=256`; `0 = auto`, capped at `min(files, clamp(cores, 1, 8))`).
  - `--json`: emits strict RFC 8259 minified JSONL diagnostics on `stdout` (same schema as `mimir check --json`).
  - `--`: ends flag parsing so subsequent positional paths starting with `-` are treated as file paths.

## 2. Target Resolution & Safety Guarantees

- **Positional `[paths...]`:** resolved relative to `cwd` (missing path fails fast with exit `2`). Directories are walked honoring `[workspace].ignore` and `respect_gitignore` (not `workspace.include`). Filtered to the 19 supported dialects, deduplicated, and sorted lexicographically.
- **Workspace mode (no positional paths):** walks `<project_root>` using `[workspace]` (`include`, `ignore`, `respect_gitignore`) and filters to the 19 supported dialects.
- **Per-file `[[overrides]]`:** `[overrides.fmt]` rules apply in declaration order against `/`-normalized project-root-relative paths; later matching rules win per overridden key.
- **Syntax-error safety:** files with syntax errors are **never** modified on disk. Parse diagnostics are emitted to `stdout` and `mimir fmt` exits `1`.
- **Comment preservation & idempotency:** formatting preserves 100% of comments (guarded by `F6003`) and is strictly idempotent (`fmt(fmt(x)) == fmt(x)`).

## 3. Supported Dialects (19 Formats)

| Category | Extensions | Notes |
|---|---|---|
| JavaScript | `.js`, `.mjs`, `.cjs`, `.jsx` | `.js`/`.mjs`/`.jsx` parsed as ES Module; `.cjs` as Script. |
| TypeScript | `.ts`, `.mts`, `.cts`, `.tsx`, `.d.ts`, `.d.mts`, `.d.cts` | `.ts`/`.mts`/`.tsx`/`.d.*` as Module; `.cts` as Script. |
| Frameworks | `.svelte`, `.astro` | Svelte 5 runes/snippets + Astro frontmatter/directives. |
| Web / Styles | `.html`, `.htm`, `.css` | HTML5 + modern CSS (CSS Modules, Tailwind v4, scoped CSS). |
| Data / Config | `.json`, `.jsonc`, `.toml`, `.yaml`, `.yml`, `.xml` | Strict JSON never emits trailing commas; YAML always uses spaces per YAML 1.2; XML preserves `xml:space="preserve"`, CDATA, PIs. |
| Docs | `.md`, `.markdown` | CommonMark + GFM tables, YAML/TOML frontmatter, fenced code blocks. |

## 4. Recursive Embedded Formatting

Host formats automatically delegate embedded blocks to Mimir's real language formatters (depth-bounded at `4`; broken embedded blocks fall back safely to verbatim without corrupting the host file):

- **HTML (`.html`, `.htm`):** `<script>` (JS/TS/JSON) and `<style>` (CSS) with indent-adjusted `line_width`.
- **Svelte 5 (`.svelte`):** `<script>` (JS/TS), `<style>` (CSS), and template `{expr}` / `{@const}` expressions.
- **Astro (`.astro`):** `---` frontmatter (TS/TSX), `<script>`, and `<style>` (CSS).
- **Markdown (`.md`, `.markdown`):** YAML/TOML frontmatter (`---`/`+++`) and fenced code blocks (`js`, `ts`, `jsx`, `tsx`, `css`, `html`, `json`, `jsonc`, `toml`, `yaml`, `xml`, `svelte`, `astro`).

## 5. HTML Whitespace Sensitivity & Ignore Directives

### `html_whitespace` Modes (HTML / Svelte / Astro)
- `"css"` (default): respects CSS `display` semantics (breaks freely around block elements, hugs tags around inline elements to avoid introducing visual spaces).
- `"strict"`: treats all elements as whitespace-sensitive (never inserts or removes significant boundary spaces).
- `"ignore"`: treats all whitespace around tags as insignificant (maximum line-wrapping freedom).
- `<pre>`, `<textarea>`, and Astro `is:raw` subtrees are always preserved verbatim.

### `mimir-fmt-ignore` Directive
Place `mimir-fmt-ignore` as a standalone token in a leading comment to preserve the immediately following statement, declaration, rule, element, or block verbatim:
- JS/TS/JSONC: `// mimir-fmt-ignore` or `/* mimir-fmt-ignore */`
- CSS: `/* mimir-fmt-ignore */`
- HTML/Svelte/Astro/XML/Markdown: `<!-- mimir-fmt-ignore -->`
- TOML/YAML: `# mimir-fmt-ignore`

## 6. Explicit Import & CSS Property Sorting

Sorting is **100% explicit (zero hidden presets)**, configured via `[fmt].import_order` and `[fmt].css_order` (and overridable per glob via `[overrides.fmt]`, including `""` to disable sorting on legacy files). Linked order files are loaded and strictly validated once before formatting; missing or invalid order files fail fast with exit `2`.

### Import Sorting (`.mimir/fmt/import-order.toml`)
Applies to JS/TS/JSX/TSX files and embedded `<script>` / `<script module>` / Astro frontmatter blocks:
- **Required keys:** `sort_specifiers: bool`, `blank_lines_between_groups: bool`, `type_imports: "separate-after" | "separate-before" | "inline"`, and at least one `[[group]]` (`name`, non-empty `patterns: string[]`).
- **Specificity matching:** exact literal > specific glob (`"node:*"`, `"$lib/*"`, `"@/*"`, `"../*"`, `"./*"`) > bare wildcard `"*"` (matches bare package specifiers only, never `.` or `/`). Earlier group breaks ties; unmatched imports sort after all explicit groups.
- **Safety invariants:** side-effect imports (`import "./polyfill.css"`), non-import statements, `mimir-fmt-ignore` comments, and floating detached comments separated by blank lines act as **hard chunk barriers** — imports never cross a barrier. Attached leading/trailing comments travel with their import.

### CSS Property Sorting (`.mimir/fmt/css-order.toml`)
Applies to `.css` files and embedded `<style>` blocks in `.html`, `.svelte`, and `.astro`:
- **Required keys:** `unspecified: "bottom" | "top" | "preserve"`, and at least one `[[group]]` (`name`, `properties: string[]` of standard CSS property names or `"--*"` for custom properties).
- **Strict validation:** unknown CSS properties (`X9215`, with Levenshtein fix suggestions), duplicates (`X9216`), and any shorthand listed after one of its longhands (`X9217`) fail fast with exit `2`.
- **Cascade-safe Kahn sorting:** within each contiguous declaration run (broken by nested rules, at-rules, `mimir-fmt-ignore`, or detached blank-line comments), declarations are topologically sorted so **every shorthand/longhand pair, duplicate property, and `all` reset preserves its original cascade order**. Custom properties (`--*`) follow `"--*"` rank; vendor-prefixed and unknown properties follow `unspecified`.

### Order Template Lifecycle (`mimir fmt order diff|sync` & `notice[X9201]`)
Files written by `mimir init` carry a line-1 self-verifying header `# mimir-template-sha256: <64-hex>`:
- **`notice[X9201]` (non-fatal):** when `css_order` omits standard CSS properties from Mimir's canonical taxonomy, `mimir fmt` and `mimir validate` emit one compact notice on `stderr` (`notice[X9201] <path>: <N> new CSS properties missing (...) -> run 'mimir fmt order diff' or 'mimir fmt order sync'`). Exit code remains `0` (never breaks CI).
- **`mimir fmt order diff [--json] [--config <path>]`:** reports managed template status (`up-to-date` | `clean-outdated` | `modified` | `unmanaged`) and lists missing standard CSS properties with their semantic insertion targets `(group/subgroup -> target_group after <prop>)`. Exits `0`.
- **`mimir fmt order sync [--dry-run] [--merge] [--reset] [--yes] [--config <path>]`:**
  - Default (no `--merge`/`--reset`): if `up-to-date`, exits `0`; if `clean-outdated` (recorded SHA-256 matches body -> unmodified older Mimir template), performs a **clean 1:1 upgrade** to the latest central/embedded template; if `modified` or `unmanaged`, **refuses to overwrite** (exit `2`) and prints exact `diff` / `--merge` / `--reset` commands.
  - `--merge`: semantically inserts only missing CSS properties into the user's `css_order` file while preserving 100% of custom order, comments, and formatting (respects `--dry-run`).
  - `--reset`: unconditionally writes the latest central/embedded template(s) stamped with `# mimir-template-sha256:` (respects `--dry-run`).

## 7. Formatter Diagnostic Codes (`F6001..F6006`, `F6101..F6106`, `X9201..X9218`) & Exit Codes

Underlying language syntax errors emit their native domain codes (`L0xxx`, `P1xxx`, `T3xxx`, `H5xxx`, `M7xxx`, `C8xxx`). Formatter-specific codes occupy `F6001..F6006` (core), `F6101..F6106` (`import-order.toml` schema), and `X9201`, `X9210..X9218` (`css-order.toml` notice & schema):

| Code | Tag | Meaning |
|---|---|---|
| `F6001` | `fmt.parse_error` | Input could not be parsed or exceeded max source size; file left untouched. |
| `F6002` | `fmt.unsupported_dialect` | Unsupported file extension / dialect. |
| `F6003` | `fmt.comment_loss` | Internal comment-preservation invariant tripped; file left untouched. |
| `F6004` | `fmt.depth_limit` | Maximum AST/nesting depth exceeded. |
| `F6005` | `fmt.oom` | Out of memory during formatting. |
| `F6006` | `fmt.not_formatted` | File differs from formatted output (`--check` mode). |
| `F6101..F6106` | `fmt.import_order.*` | Strict `import-order.toml` schema error (unknown/missing key, type mismatch, invalid value, empty groups, >256 KiB). |
| `X9201` | `fmt.css_order_outdated` | Non-fatal `stderr` notice: configured `css_order` omits standard CSS properties. |
| `X9210..X9218` | `css_order.*` | Strict `css-order.toml` error (size, unknown/missing key, type/value, unknown/duplicate property, shorthand after longhand, empty groups). |

| Exit Code | Meaning |
|---|---|
| `0` | Success (all files formatted cleanly, already formatted under `--check`/`--diff`, or `order diff`/`sync` succeeded; non-fatal `notice[X9201]` still exits `0`). |
| `1` | Unformatted files (`--check`/`--diff`), syntax/parse errors, or invalid `mimir.toml`. |
| `2` | CLI usage error (mutually exclusive flags, invalid `--threads`), missing `mimir.toml`, missing `[fmt]`, missing/invalid `css_order` or `import_order`, customized template refused by `order sync`, missing positional path, or unsupported `--stdin` dialect. |
| `3` | Filesystem I/O error or internal OOM. |
