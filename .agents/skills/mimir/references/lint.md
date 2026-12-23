# Mimir Linter Reference (`mimir lint`)

## 1. Preconditions, Flags & Exit Codes

```bash
mimir lint [paths...] [--fix] [--fix-unsafe] [--only <parts>] [--no-type-aware] [--no-typos] [--no-unused] [--no-arch] [--list-rules] [--config <path>] [--threads <N>] [--json]
```

- Requires a valid `mimir.toml` containing a `[lint]` section (missing config or missing `[lint]` exits `2` on `stderr`). `--list-rules` works without `mimir.toml`.
- **Execution & auto-fix flags:**
  - `--fix`: applies `.Safe` fixes in place using a bounded multi-pass convergence loop (up to 10 passes) with atomic multi-edit validation, XXH3 cycle detection, and syntax non-regression rollback. Never applies `.Suggestion` or `.Dangerous` edits.
  - `--fix-unsafe`: applies `.Safe` and `.Suggestion` fixes in place (never `.Dangerous`), using the same multi-pass cycle and syntax-regression guards.
  - `--only <parts>`: run only the comma-separated subset of subsystems from `rules`, `type-aware`, `typos`, `unused`, `arch`, `plugins`.
  - `--no-type-aware`: disable `ts/*` type-aware rules for this run (overrides `lint.type_aware`).
  - `--no-typos`: disable `typos/no-misspelling` for this run (overrides `lint.typos`).
  - `--no-unused`: disable project-wide `unused/*` (Knip) analysis for this run (overrides `lint.unused`).
  - `--no-arch`: disable project-wide `arch/*` cycle and boundary guardrails for this run.
  - `--list-rules`: print compact `code | rule | domain | default | fix | summary` table of all 99 built-in rules to `stdout` and exit `0`.
  - `--config <path>`: explicit `mimir.toml` path (skips upward discovery).
  - `--threads <N>`: override `workspace.threads` (`0..=256`, `0 = auto`).
  - `--json`: emit strict RFC 8259 minified JSONL diagnostics on `stdout` (identical schema to `mimir check --json`; empty `stdout` on 0 diagnostics).
  - `--`: ends flag parsing so subsequent positional paths starting with `-` are treated as file paths.

| Exit Code | Meaning |
|---|---|
| `0` | Clean (no lint errors; warnings only when `warnings_as_errors = false`), or `--list-rules`. |
| `1` | Lint errors found (or warnings promoted when `warnings_as_errors = true`), or invalid/oversized `mimir.toml`. |
| `2` | CLI usage error, missing `mimir.toml` or `[lint]` section, missing positional path, or plugin setup failure (`X17101..X17106`, including unregistered `.mimir/plugins/*.odin`). |
| `3` | Filesystem I/O error or internal OOM. |

## 2. Strict-by-Default Philosophy (Zero Presets)

- **All 99 built-in rules are active by default** at their canonical severity (`error` or `warn`). There is **no** `preset`, `extends`, or `recommended` key.
- Adjust or disable rules explicitly under `[lint.rules]` or per-glob under `[[overrides]]` `[overrides.lint.rules]` using `"off"`, `"warn"`, or `"error"`.
- **Supported rule keys:** exact rule name (`"no-explicit-any"`), `"*"`, domain globs (`"security/*"`, `"ts/*"`, `"html/*"`, `"css/*"`, `"svelte/*"`, `"astro/*"`, `"perf/*"`, `"complexity/*"`, `"unused/*"`, `"arch/*"`, `"typos/*"`, `"lint/*"`, `"plugin/*"`), or `"plugin/<name>"`. Unknown keys fail with `lint/unknown-rule` and a closest-match suggestion (Levenshtein distance `<= 2`).
- **Complexity Thresholds (`[lint.complexity]` / `[overrides.lint.complexity]`):** Included explicitly with defaults in `templates/mimir.toml` (optional in validator). Tunes `cognitive_warn` (`1..1000`, def `15`), `cognitive_error` (`1..1000`, def `25`), `nesting_warn` (`1..100`, def `4`), and `nesting_error` (`1..100`, def `6`).
  - **2-tier severity contract:** When a complexity rule has **no** explicit override in `[lint.rules]`, crossing `*_error` auto-escalates to `error` while `>= *_warn` emits `warn`. When explicitly overridden in `[lint.rules]` (or `[overrides.lint.rules]`), `"off"` disables it, `"warn"` pins it to `warn` at `>= *_warn` (never auto-escalates), and `"error"` promotes `>= *_warn` directly to `error`.
- **AI Anti-Laziness Rule (`complexity/*`):** Always resolve `complexity/max-cognitive` and `complexity/max-nesting` **first** by refactoring (early returns / guard clauses, flattening nested branches, extracting cohesive helpers). Only add `// mimir-lint-disable-next-line complexity/max-cognitive -- <reason>` for genuine state machines, parsers, or protocol dispatchers where splitting harms readability — and ALWAYS state an explicit `-- <reason>`. Never blindly silence complexity rules.

```toml
[lint]
type_aware = true
typos = true
unused = true
entry_points = ["scripts/release.ts"]
ignore_words = ["mimir", "sveltekit"]
plugins = [".mimir/plugins/no_todo_comment.odin"]
warnings_as_errors = false

[lint.rules]
"no-explicit-any" = "off"
"perf/*" = "error"

[[overrides]]
files = ["**/*.test.ts", "**/*.spec.ts"]
[overrides.lint]
typos = false
[overrides.lint.rules]
"no-unused-vars" = "off"
"ts/no-floating-promises" = "warn"
```

## 3. Format Coverage Matrix & Subsystems

| Formats | Active Rules & Subsystems |
|---|---|
| **JS / TS / JSX / TSX** (`.js`, `.mjs`, `.cjs`, `.jsx`, `.ts`, `.mts`, `.cts`, `.tsx`) | 48 built-in JS/TS rules (correctness, security, suspicious, perf, complexity) + 8 type-aware `ts/*` rules + `unused/*` (Knip) + `arch/*` (cycles/boundaries) + `typos/no-misspelling` + plugins. |
| **Svelte 5 & Astro** (`.svelte`, `.svelte.ts`/`.svelte.js`, `.astro`) | Embedded `<script>` / frontmatter JS/TS + type-aware `ts/*` + embedded `<style>` CSS + Web/Svelte/Astro rules + `unused/*` + `arch/*` + `typos/no-misspelling` + plugins. |
| **HTML5 & CSS** (`.html`, `.htm`, `.css`) | Web HTML/CSS rules + markup `security/*` rules (`no-unsafe-href`, `no-target-blank`) + CSS `@import` in `unused/*` & `arch/*` + `typos/no-misspelling` + plugins. |
| **JSON / JSONC / TOML / YAML / XML / Markdown** (`.json`, `.jsonc`, `.toml`, `.yaml`, `.yml`, `.xml`, `.md`, `.markdown`) | Syntax & duplicate-key validation + `typos/no-misspelling` + `security/no-hardcoded-secret` + plugins (no style bloat). |

### Subsystem Contracts
- **Type-aware (`ts/*`):** Powered by Mimir's native TypeScript typechecker. Works **with or without** a `[check]` section: when `[check]` is omitted, Mimir typechecks the discovered TS/JSX/TSX/Svelte/Astro files directly (auto-enabling Svelte/Astro/JSX from file extensions); when `[check]` is present, it also inherits `[check].tsconfig`, `skip_lib_check`, and framework flags.
- **Unused / Knip (`unused/*`):** Project-wide module and dependency reachability across single packages and monorepo workspaces (`package.json`, `pnpm-workspace.yaml`, `tsconfig.json`, CSS `@import`, Svelte/Astro imports). When explicit `[paths...]` are passed to `mimir lint`, Knip still analyzes the full project graph (preventing false unused positives from omitted importers) and filters emitted diagnostics to the requested target paths. Automatic entry points include `package.json` (`main`, `module`, `types`, `typings`, `svelte`, `browser`, `bin`, `exports`, and local scripts referenced in `scripts`), root `*.config.*`, `*.test.*`/`*.spec.*`, SvelteKit (`src/routes/**/+*`, `src/hooks.*`, `src/params/*`, `src/service-worker.*`), Astro (`src/pages/**`, `src/middleware.*`, `src/content/config.*`, `src/content.config.*`, `src/actions/index.*`), and default root entries (`index.*`, `src/index.*`, `src/main.*` when `entry_points = []`). Declare extra entries via `[lint].entry_points`.
- **Architecture Guardrails (`arch/*`):** Shares the exact same single-parse resolved project module graph as `unused/*` (and runs independently even when `[lint].unused = false`). `arch/no-cycles` (`X17501`) uses iterative Tarjan SCC (`O(V + E)`) over runtime edges only (`import type` back-edges produce zero false positives) and reports one deterministic canonical shortest cycle per SCC starting at the lexicographically smallest relative path. `arch/no-boundary-violation` (`X17502`) enforces declarative top-level `[[boundaries]]` rules in `mimir.toml`. When explicit `[paths...]` are passed to `mimir lint`, Mimir still analyzes the full workspace graph and filters emitted `arch/*` diagnostics to the requested target paths (so a cycle whose canonical starting file is outside `[paths...]` is filtered out unless that starting file is included).
- **Typos (`typos/no-misspelling`):** Case-preserving misspelling checks on identifiers, string literals, comments, and markup text. Whitelist project/domain terms in `[lint].ignore_words`.
- **Plugins (`plugin/*`):** Native compiled Odin shared libraries under `.mimir/plugins/*.odin`; see [Native Odin Plugins Reference](./plugins.md).

## 4. Complete Built-In Rule Catalog (99 Rules)

### JS/TS Correctness (`X10001..X10018`)

| Code | Rule | Default | Fix | Summary |
|---|---|---|---|---|
| `X10001` | `no-undef` | `error` | `none` | Disallow undeclared identifiers. |
| `X10002` | `no-unreachable` | `error` | `none` | Disallow unreachable statements after terminating control flow. |
| `X10003` | `no-constant-condition` | `error` | `none` | Disallow constant expressions in conditions. |
| `X10004` | `no-compare-neg-zero` | `error` | `suggestion` | Disallow comparing against `-0`. |
| `X10005` | `use-isnan` | `error` | `suggestion` | Require `Number.isNaN()` instead of comparing with `NaN`. |
| `X10006` | `valid-typeof` | `error` | `none` | Enforce comparing `typeof` expressions against valid strings. |
| `X10007` | `no-self-assign` | `error` | `none` | Disallow assignments where both sides are identical. |
| `X10008` | `no-self-compare` | `error` | `none` | Disallow comparisons where both sides are identical. |
| `X10009` | `no-dupe-keys` | `error` | `none` | Disallow duplicate keys in object literals. |
| `X10010` | `no-dupe-case` | `error` | `none` | Disallow duplicate case labels in switch statements. |
| `X10011` | `no-fallthrough` | `error` | `none` | Disallow unintentional fallthrough of switch cases. |
| `X10012` | `no-unsafe-finally` | `error` | `none` | Disallow control flow statements in `finally` blocks. |
| `X10013` | `no-unsafe-negation` | `error` | `suggestion` | Disallow negating left operand of relational operators. |
| `X10014` | `no-async-promise-executor` | `error` | `none` | Disallow using an async function as a Promise executor. |
| `X10015` | `no-cond-assign` | `error` | `none` | Disallow assignment operators in conditional expressions. |
| `X10016` | `no-empty-character-class` | `error` | `none` | Disallow empty character classes in regular expressions. |
| `X10017` | `no-invalid-remove-event-listener` | `error` | `none` | Disallow inline functions or `.bind()` calls in `removeEventListener()`. |
| `X10018` | `throw-new-error` | `error` | `safe` | Require `new` when throwing built-in Error constructors (`Error`, `TypeError`, etc.). |

### Security (`X11001..X11008`)

| Code | Rule | Default | Fix | Summary |
|---|---|---|---|---|
| `X11001` | `security/no-eval` | `error` | `none` | Disallow `eval()`, `new Function()`, and string timer evaluation. |
| `X11002` | `security/no-redos` | `error` | `none` | Disallow regular expressions vulnerable to catastrophic backtracking. |
| `X11003` | `security/no-hardcoded-secret` | `error` | `none` | Disallow hardcoded API keys, tokens, and private secrets. |
| `X11004` | `security/no-inner-html` | `error` | `none` | Disallow unsanitized `innerHTML`, `outerHTML`, and `document.write` sinks. |
| `X11005` | `security/no-unsafe-href` | `error` | `none` | Disallow `javascript:` and `vbscript:` URLs in `href` or `src` sinks. |
| `X11006` | `security/no-proto-pollution` | `error` | `none` | Disallow writes to `__proto__`, `constructor.prototype`, or `prototype`. |
| `X11007` | `security/no-shell-injection` | `error` | `none` | Disallow dynamic command strings in `child_process` exec calls. |
| `X11008` | `security/no-target-blank` | `error` | `safe` | Require `rel="noopener noreferrer"` on `target="_blank"` links. |

### JS/TS Suspicious (`X12001..X12015`) & Suppression Meta (`X12998..X12999`)

| Code | Rule | Default | Fix | Summary |
|---|---|---|---|---|
| `X12001` | `no-unused-vars` | `warn` | `none` | Disallow unused variables, parameters, and imports. |
| `X12002` | `no-debugger` | `warn` | `safe` | Disallow `debugger` statements. |
| `X12003` | `eqeqeq` | `warn` | `safe` / `suggestion` | Require `===` and `!==` instead of `==` and `!=` (`safe` only for `typeof`/same-primitive-literal; `suggestion` for general `==`/`!=`). |
| `X12004` | `no-var` | `warn` | `suggestion` | Require `let` or `const` instead of `var`. |
| `X12005` | `no-empty` | `warn` | `none` | Disallow empty block statements. |
| `X12006` | `no-explicit-any` | `warn` | `suggestion` | Disallow explicit `any` type annotations. |
| `X12007` | `no-unused-labels` | `warn` | `none` | Disallow unused statement labels. |
| `X12008` | `no-shadow-restricted-names` | `error` | `none` | Disallow shadowing restricted global names. |
| `X12009` | `no-duplicate-imports` | `warn` | `none` | Disallow duplicate module imports. |
| `X12010` | `no-non-null-assertion` | `warn` | `none` | Disallow non-null assertions (`!`) in TypeScript. |
| `X12011` | `prefer-const` | `warn` | `safe` | Require `const` for `let` bindings that are never reassigned (skips uninitialized `let`, ambient `declare let`, and Svelte 5 runes). |
| `X12012` | `no-console` | `warn` | `none` | Disallow `console.log`/`debug`/`info`/`trace`/`dir`/`table`/`time`/`timeEnd` (allows `console.warn` and `console.error`). |
| `X12013` | `explicit-function-return-type` | `warn` | `none` | Require explicit return types on named functions, class methods, and untyped top-level/exported arrow/function variables in TypeScript. |
| `X12014` | `prefer-node-protocol` | `warn` | `safe` | Require the `node:` protocol prefix for Node.js built-in module imports. |
| `X12015` | `no-useless-promise-resolve-reject` | `warn` | `none` | Disallow returning `Promise.resolve()` or `Promise.reject()` inside `async` functions. |
| `X12998` | `lint/unknown-suppression` | `warn` | `suggestion` | Disallow unknown rule names in suppression directives. |
| `X12999` | `lint/unused-suppression` | `warn` | `safe` | Disallow suppression directives that do not suppress any diagnostic. |

### Performance (`X13001..X13005`)

| Code | Rule | Default | Fix | Summary |
|---|---|---|---|---|
| `X13001` | `perf/no-await-in-loop` | `warn` | `none` | Disallow `await` inside loops where `Promise.all` may batch work. |
| `X13002` | `perf/no-accumulating-spread` | `warn` | `none` | Disallow quadratic spread accumulation inside `reduce` or loops. |
| `X13003` | `perf/no-regex-in-loop` | `warn` | `none` | Disallow constructing `new RegExp()` inside loops. |
| `X13004` | `perf/no-delete` | `warn` | `suggestion` | Disallow `delete` operator on object properties (deoptimizes hidden classes). |
| `X13005` | `perf/no-sync-fs-in-async` | `warn` | `none` | Disallow synchronous `fs.*Sync` calls inside `async` functions. |

### Complexity (`X13501..X13502`)

| Code | Rule | Default | Fix | Summary |
|---|---|---|---|---|
| `X13501` | `complexity/max-cognitive` | `warn` / `error` | `none` | Enforce maximum cognitive complexity per function (default warn `>= 15`, auto-escalate error `>= 25`). |
| `X13502` | `complexity/max-nesting` | `warn` / `error` | `none` | Enforce maximum control-flow nesting depth per function (default warn `>= 4`, auto-escalate error `>= 6`). |

### Web — HTML5, CSS, Svelte 5, Astro (`X14001..X14608`)

| Code | Rule | Default | Fix | Summary |
|---|---|---|---|---|
| `X14001` | `html/require-img-alt` | `warn` | `none` | Require `alt` attribute on `img` elements. |
| `X14002` | `html/no-duplicate-id` | `error` | `none` | Disallow duplicate `id` attribute values in HTML documents. |
| `X14201` | `css/no-duplicate-declarations` | `warn` | `none` | Disallow duplicate CSS property declarations in the same block. |
| `X14202` | `css/no-empty-block` | `warn` | `safe` | Disallow empty CSS rule blocks. |
| `X14203` | `css/no-unknown-property` | `warn` | `none` | Disallow unknown CSS property names. |
| `X14401` | `svelte/require-each-key` | `warn` | `none` | Require key expression in Svelte `{#each}` blocks. |
| `X14402` | `svelte/no-state-mutated-in-derived` | `error` | `none` | Disallow mutating `$state` variables inside `$derived` computations. |
| `X14403` | `svelte/no-debug-tag` | `warn` | `safe` | Disallow `{@debug}` tags in Svelte templates. |
| `X14404` | `svelte/no-class-directive` | `warn` | `none` | Disallow deprecated `class:` directive; use `class` with object/array syntax. |
| `X14405` | `svelte/no-use-action` | `warn` | `none` | Disallow deprecated `use:action` directive; use Svelte 5 `{@attach ...}` attachments. |
| `X14406` | `svelte/no-legacy-context` | `warn` | `none` | Disallow `getContext`/`setContext`/`hasContext` imports from `"svelte"`; use `createContext`. |
| `X14407` | `svelte/no-document-query` | `warn` | `none` | Disallow direct `document.querySelector*`/`getElement*` queries inside `.svelte` components; use `bind:this` or `{@attach}`. |
| `X14408` | `svelte/no-const-tag` | `warn` | `none` | Disallow legacy `{@const ...}` tag; use `{let x = $derived(...)}` or `{const x = ...}`. |
| `X14409` | `svelte/no-reactive-template-const` | `error` | `none` | Disallow `$derived`/`$state` runes inside `{const ...}` template tags; use `{let ...}`. |
| `X14410` | `svelte/require-rune-in-template-let` | `error` | `none` | Require `$derived`/`$state` runes in `{let ...}` template tags (or use `{const ...}` for static values). |
| `X14411` | `svelte/no-event-directive` | `warn` | `none` | Disallow deprecated `on:*` directives; use `on<event>` attributes, callback props, or `on` from `"svelte/events"`. |
| `X14412` | `svelte/no-let-directive` | `warn` | `none` | Disallow deprecated `let:*` directives; use `{#snippet name(param)}` parameters. |
| `X14413` | `svelte/no-script-context-module` | `warn` | `safe` | Disallow deprecated `<script context="module">`; use `<script module>`. |
| `X14414` | `svelte/no-legacy-slots` | `warn` | `none` | Disallow legacy `<slot>`, `slot="..."`, `<svelte:fragment>`, and `$$slots`; use `{#snippet}` and `{@render}`. |
| `X14415` | `svelte/no-svelte-component` | `warn` | `none` | Disallow deprecated `<svelte:component>`; render dynamic components directly (`<Comp />`). |
| `X14416` | `svelte/no-svelte-self` | `warn` | `none` | Disallow deprecated `<svelte:self>`; import the component itself instead. |
| `X14417` | `svelte/no-legacy-options` | `warn` | `none` | Disallow deprecated `<svelte:options>` attributes (`accessors`, `immutable`, `runes={false}`). |
| `X14601` | `astro/no-unused-define-vars` | `warn` | `none` | Disallow unused variables passed via Astro `define:vars`. |
| `X14602` | `astro/no-non-serializable-client-prop` | `error` | `none` | Disallow non-serializable props on Astro `client:*` island components. |
| `X14603` | `astro/no-deprecated-astro-glob` | `warn` | `none` | Disallow removed `Astro.glob()` in favor of `import.meta.glob()` or Content Layer `glob()`. |
| `X14604` | `astro/no-deprecated-view-transitions` | `warn` | `safe` | Disallow deprecated `ViewTransitions` import from `astro:transitions` in favor of `ClientRouter`. |
| `X14605` | `astro/no-deprecated-zod-import` | `warn` | `safe` | Disallow deprecated `z` import from `astro:content` or `astro:schema` in favor of `astro/zod`. |
| `X14606` | `astro/no-deprecated-entry-render` | `warn` | `none` | Disallow removed `entry.render()` in favor of `render(entry)` from `astro:content`. |
| `X14607` | `astro/no-set-html-directive` | `error` | `none` | Disallow `set:html` directive in Astro templates to prevent XSS. |
| `X14608` | `astro/no-conflict-set-directives` | `error` | `none` | Disallow conflicting `set:html` and `set:text` directives or children on tags using `set:*`. |

### Type-Aware TypeScript (`X15001..X15008`)

| Code | Rule | Default | Fix | Summary |
|---|---|---|---|---|
| `X15001` | `ts/no-floating-promises` | `error` | `suggestion` | Require Promise-like statements to be awaited, returned, or handled. |
| `X15002` | `ts/no-misused-promises` | `error` | `none` | Disallow Promises in conditional checks or void-returning callbacks. |
| `X15003` | `ts/await-thenable` | `error` | `suggestion` | Disallow awaiting a value that is not a Thenable. |
| `X15004` | `ts/no-unnecessary-condition` | `warn` | `none` | Disallow conditionals where types are always truthy or always falsy. |
| `X15005` | `ts/switch-exhaustiveness` | `error` | `none` | Require `switch` statements over union types to be exhaustive. |
| `X15006` | `ts/no-base-to-string` | `error` | `none` | Disallow stringifying objects that evaluate to `[object Object]`. |
| `X15007` | `ts/return-await` | `warn` | `safe` / `suggestion` | Enforce consistent returning of awaited Promises in `try`/`catch` (`safe` when removing redundant `return await` outside `try`; `suggestion` when inserting `await` inside `try`/`catch`). |
| `X15008` | `ts/no-unnecessary-type-assertion` | `warn` | `safe` | Disallow type assertions that do not change the expression type. |

### Typos (`X16001`)

| Code | Rule | Default | Fix | Summary |
|---|---|---|---|---|
| `X16001` | `typos/no-misspelling` | `warn` | `safe` / `suggestion` / `none` | Flag common misspellings (`safe` in comments and markup prose; `suggestion` in identifiers; `none` in string literals). |

### Unused / Knip (`X17001..X17008`)

| Code | Rule | Default | Fix | Summary |
|---|---|---|---|---|
| `X17001` | `unused/files` | `warn` | `none` | Report source files unreachable from project entry points. |
| `X17002` | `unused/exports` | `warn` | `none` | Report exported runtime symbols never imported by other modules. |
| `X17003` | `unused/types` | `warn` | `none` | Report exported types and interfaces never referenced externally. |
| `X17004` | `unused/dependencies` | `warn` | `none` | Report `package.json` dependencies never imported in source. |
| `X17005` | `unused/unlisted-dependencies` | `error` | `none` | Report imported packages missing from `package.json` dependencies. |
| `X17006` | `unused/binaries` | `warn` | `none` | Report unlisted CLI binaries invoked in `package.json` scripts. |
| `X17007` | `unused/duplicate-exports` | `warn` | `none` | Report symbols exported multiple times from the same module. |
| `X17008` | `unused/unresolved-imports` | `error` | `none` | Report module import specifiers that cannot be resolved. |

### Architecture Guardrails (`X17501..X17502`)

| Code | Rule | Default | Fix | Summary |
|---|---|---|---|---|
| `X17501` | `arch/no-cycles` | `error` | `none` | Disallow circular runtime module dependencies (skips `import type` back-edges; Tarjan SCC `O(V + E)`). |
| `X17502` | `arch/no-boundary-violation` | `error` | `none` | Enforce declarative `[[boundaries]]` module import rules in `mimir.toml`. |

## 5. Inline Suppressions

Supported in `// ...`, `/* ... */`, and `<!-- ... -->` comments (string and template literal contents are ignored). All 5 directive forms accept an optional comma- or space-separated rule list (omit or use `*` for all lint rules) and an optional `-- reason` suffix:

```ts
// mimir-lint-disable-next-line no-explicit-any -- external SDK payload
export function handle(raw: any) {}

const x = 1 == 1; // mimir-lint-disable-line eqeqeq, no-self-compare -- intentional test

/* mimir-lint-disable security/*, ts/no-floating-promises -- legacy bootstrap */
void initLegacy();
/* mimir-lint-enable security/*, ts/no-floating-promises */

<!-- mimir-lint-disable-file html/require-img-alt -- generated email template -->
```

- **Allowed patterns:** exact rule name (`no-undef`), `*`, domain globs (`security/*`, `ts/*`, `html/*`, `css/*`, `svelte/*`, `astro/*`, `perf/*`, `complexity/*`, `unused/*`, `arch/*`, `typos/*`, `lint/*`, `plugin/*`), or `plugin/<name>`.
- **Scope boundary:** Suppressions apply **only** to lint diagnostics (`X10001..X18999`). They **never** suppress lexer (`L*`), parser (`P*`), semantic (`S*`), typechecker (`T*`), framework host (`H*`), formatter (`F*`), markup (`M*`), or CSS (`C*`) diagnostics.
- **Self-checking directives:**
  - Unrecognized rule names emit `X12998` (`lint/unknown-suppression`) with a `.Suggestion` fix when a valid rule name is within edit distance `<= 2`.
  - Directives that suppress no diagnostics emit `X12999` (`lint/unused-suppression`) with a `.Safe` fix (removed automatically by `mimir lint --fix`). Unused-suppression checks are automatically skipped for domains disabled via `--only` or `--no-*`.
