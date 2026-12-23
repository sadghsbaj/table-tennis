# Mimir Native Odin Lint Plugins Reference

## 1. Registration, Security & Auto-Build Contract

- **Location & Git:** Author custom lint plugins as standalone Odin files under `.mimir/plugins/*.odin`. Keep `.mimir/` committed to Git (**never** add `.mimir/` to `.gitignore`).
- **Explicit registration (fail-fast):** Every `.odin` file inside `.mimir/plugins/` **must** be explicitly listed in `mimir.toml` under `[lint].plugins`:
  ```toml
  [lint]
  plugins = [".mimir/plugins/no_todo_comment.odin"]
  ```
  Any unlisted `.odin` file present in `.mimir/plugins/` triggers fail-fast error `X17101` (exit `2`) so dormant or shadow plugins can never accumulate silently. Standard Odin unit test files ending in `*_test.odin` are automatically exempted from `X17101` so tests can live directly alongside `<rule>.odin`.
- **Path confinement:** Every entry in `[lint].plugins` must be a project-relative `.odin` path — no absolute paths, no drive prefixes (`C:`), no `..` traversal segments (`X9114` during config validation), and no symlink escaping the project root (`X17102` at runtime).
- **Automatic build & cache:** On first run (or when source, Odin compiler version, or ABI changes), Mimir compiles each plugin automatically via:
  ```bash
  odin build <plugin.odin> -file -build-mode:shared -o:speed
  ```
  The compiled shared library is cached at `$XDG_CACHE_HOME/mimir/plugins/<sha256>.so` (`.dylib` on macOS; defaults to `$HOME/.cache/mimir/plugins/` if `XDG_CACHE_HOME` is unset). Subsequent runs are instant cache hits with zero rebuild overhead.

### Plugin Infrastructure Error Codes (`X17101..X17106`, Exit `2`)

| Code | Meaning |
|---|---|
| `X17101` | Unregistered `.odin` file found in `.mimir/plugins/` (add to `[lint].plugins` or remove file). |
| `X17102` | Plugin path or symlink resolves outside the project root. |
| `X17103` | Registered plugin file in `[lint].plugins` does not exist on disk. |
| `X17104` | `odin build` failed to compile the plugin source. |
| `X17105` | Failed to `dlopen` compiled shared library or missing exported symbol (`mimir_plugin_info` / `mimir_plugin_lint`). |
| `X17106` | Plugin `abi_version` does not match host `MIMIR_PLUGIN_ABI_VERSION` (`1`). |

## 2. Exact C-ABI v1 Specification

Copy these definitions verbatim into your plugin file. Struct layouts match `packages/lint/plugin/abi.odin` byte-for-byte with explicit padding and natural C alignment:

```odin
MIMIR_PLUGIN_ABI_VERSION :: u32(1)

Mimir_Str :: struct {
	ptr:  [^]u8,
	len:  u32,
	_pad: u32,
}

Mimir_Span :: struct {
	start: u32,
	end:   u32,
}

Mimir_Plugin_Token :: struct {
	kind:  u16,
	_pad:  u16,
	start: u32,
	end:   u32,
}

Mimir_Plugin_Fix_Edit :: struct {
	start:       u32,
	end:         u32,
	replacement: Mimir_Str,
}

Mimir_Plugin_Diag :: struct {
	code:       u16,
	severity:   u8,
	fix_kind:   u8,
	_pad0:      u32,
	span:       Mimir_Span,
	rule_name:  Mimir_Str,
	message:    Mimir_Str,
	fix_desc:   Mimir_Str,
	edits:      [^]Mimir_Plugin_Fix_Edit,
	edit_count: u32,
	_pad1:      u32,
}

Mimir_Plugin_File_View :: struct {
	path:        Mimir_Str,
	src:         Mimir_Str,
	dialect:     u8,
	_pad0:       [3]u8,
	line_count:  u32,
	tokens:      [^]Mimir_Plugin_Token,
	token_count: u32,
	_pad1:       u32,
}

Mimir_Plugin_Info :: struct {
	abi_version:  u32,
	dialect_mask: u32,
	name:         Mimir_Str,
	version:      Mimir_Str,
}

Mimir_Plugin_Emit_Fn :: #type proc "c" (ctx: rawptr, d: ^Mimir_Plugin_Diag)
```

### Required Exported Symbols

```odin
@(export)
mimir_plugin_info :: proc "c" () -> Mimir_Plugin_Info

@(export)
mimir_plugin_lint :: proc "c" (
	file: ^Mimir_Plugin_File_View,
	emit: Mimir_Plugin_Emit_Fn,
	ctx:  rawptr,
)
```

### ABI Constants & Value Ranges

| Field | Values |
|---|---|
| `Mimir_Plugin_Info.abi_version` | Must be `1` (`MIMIR_PLUGIN_ABI_VERSION`). |
| `Mimir_Plugin_Diag.code` | `18001..=18999` (emitted as `X18001..X18999`; `0` defaults to `18001`). |
| `Mimir_Plugin_Diag.severity` | `1` = Warning (`W`), `2` = Error (`E`). |
| `Mimir_Plugin_Diag.fix_kind` | `0` = None, `1` = Safe (applied by `--fix` & `--fix-unsafe`), `2` = Suggestion (applied by `--fix-unsafe`). |
| `Mimir_Plugin_File_View.dialect` | `1..=13` (see dialect table below). |
| `Mimir_Plugin_Info.dialect_mask` | Bitwise OR of `1 << (dialect - 1)` (`1 << 0`..`1 << 12`), or `0xFFFF_FFFF` for all dialects. |

| Dialect ID | Bitmask Flag | Dialect |
|---|---|---|
| `1` | `u32(1) << 0` (`0x0001`) | JS (`.js`, `.mjs`, `.cjs`) |
| `2` | `u32(1) << 1` (`0x0002`) | TS (`.ts`, `.mts`, `.cts`, `.d.ts`) |
| `3` | `u32(1) << 2` (`0x0004`) | JSX (`.jsx`) |
| `4` | `u32(1) << 3` (`0x0008`) | TSX (`.tsx`) |
| `5` | `u32(1) << 4` (`0x0010`) | HTML (`.html`, `.htm`) |
| `6` | `u32(1) << 5` (`0x0020`) | CSS (`.css`) |
| `7` | `u32(1) << 6` (`0x0040`) | Svelte (`.svelte`) |
| `8` | `u32(1) << 7` (`0x0080`) | Astro (`.astro`) |
| `9` | `u32(1) << 8` (`0x0100`) | JSON / JSONC (`.json`, `.jsonc`) |
| `10` | `u32(1) << 9` (`0x0200`) | TOML (`.toml`) |
| `11` | `u32(1) << 10` (`0x0400`) | YAML (`.yaml`, `.yml`) |
| `12` | `u32(1) << 11` (`0x0800`) | XML (`.xml`, `.svg`) |
| `13` | `u32(1) << 12` (`0x1000`) | Markdown (`.md`, `.markdown`) |
| — | `u32(0xFFFF_FFFF)` | All dialects |

### `Mimir_Plugin_File_View.tokens` Availability & `Token_Kind` Ranges

- **Populated dialects:** `tokens` is populated for **JS, TS, JSX, and TSX** (`dialect` `1..=4`, lazily retained only when a matching plugin is loaded). For all other dialects (`HTML`, `CSS`, `Svelte`, `Astro`, `JSON`, `TOML`, `YAML`, `XML`, `Markdown`), `tokens == nil` and `token_count == 0` — scan `file.src` directly.
- **`Mimir_Plugin_Token.kind` values (JS/TS/JSX/TSX `mimir:lexer.Token_Kind`):**
  - `0` = `Eof`, `3` = `Hashbang`, `4` = `Private_Ident`, `5` = `Ident`
  - `6..=43` = JS reserved keywords (`Await`..`Null`), `44..=51` = strict keywords (`Let`..`Static`), `52..=61` = JS contextual keywords (`Accessor`..`Target`), `62..=92` = TS contextual keywords (`Abstract`..`Using`)
  - `93..=150` = punctuators (`L_Paren`..`Question2_Eq`)
  - `151..=161` = numeric literals (`Decimal`..`Hex_BigInt`)
  - `162` = `Str`, `163` = `RegExp`, `164` = `No_Sub_Template`, `165` = `Template_Head`, `166` = `Template_Middle`, `167` = `Template_Tail`, `168` = `JSX_Text`
  - Comments are skipped by the JS/TS lexer; scan `file.src` bytes directly for comment-based rules.

### Rule Naming, Multi-Rule Plugins & `[lint.rules]` Overrides

- **Canonical tag normalization:** The host normalizes `diag.rule_name` to `plugin/<name>` (accepting either `"my-rule"` or `"plugin/my-rule"`). If `diag.rule_name` is empty, the host falls back to `plugin/<info.name>` (or `plugin/custom`).
- **Multi-rule plugins & shared codes:** A single plugin may emit multiple distinct `rule_name`s. Multiple plugins or rules may share code `18001` (or pick distinct codes in `18001..=18999`); inline suppressions and `[lint.rules]` match by canonical `plugin/<name>` tag, not by numeric code alone.
- **Config overrides:** `[lint.rules]` and `[overrides.lint.rules]` support `"plugin/<name>"`, `"plugin/*"`, and `"*"` with `"off" | "warn" | "error"` (last matching entry wins, so per-glob `[overrides.lint.rules]` cleanly overrides `[lint.rules]`).

## 3. ABI Safety & Concurrency Rules

- **NEVER use `#packed`:** All ABI structs rely on natural C alignment with explicit `_pad` fields. Adding `#packed` breaks host/plugin ABI layout.
- **Calling convention (`proc "c"`):** Both exported symbols must use `proc "c"`. Inside `proc "c"`, Odin's implicit `context` is absent; prefer allocation-free byte/token scanning (zero overhead). If calling Odin stdlib procedures that require `context`, explicitly initialize `context = runtime.default_context()`.
- **String & edit lifetimes:** The host synchronously deep-copies all `Mimir_Str` fields and `edits[0..<edit_count]` inside `emit(ctx, &diag)`. Stack-allocated structs, static string literals, and slices referencing `file.src` are completely safe.
- **Thread safety:** `mimir lint` calls `mimir_plugin_lint` concurrently across worker threads. Do **not** read/write unsynchronized package-level mutable globals.
- **Byte offsets:** All `Mimir_Span` and `Mimir_Plugin_Fix_Edit` positions are 0-based byte offsets into `file.src` (`start <= end <= file.src.len`).

## 4. Minimal Runnable Plugin Example

### `.mimir/plugins/no_todo_comment.odin`

Flags `// TODO` comments in JS/TS/JSX/TSX files with warning `X18001` and a `.Safe` fix that removes the comment:

```odin
package mimir_plugin_no_todo

MIMIR_PLUGIN_ABI_VERSION :: u32(1)

MIMIR_DIALECT_JS  :: u32(1) << 0
MIMIR_DIALECT_TS  :: u32(1) << 1
MIMIR_DIALECT_JSX :: u32(1) << 2
MIMIR_DIALECT_TSX :: u32(1) << 3

MIMIR_SEVERITY_WARN  :: u8(1)
MIMIR_SEVERITY_ERROR :: u8(2)

MIMIR_FIX_NONE       :: u8(0)
MIMIR_FIX_SAFE       :: u8(1)
MIMIR_FIX_SUGGESTION :: u8(2)

Mimir_Str :: struct {
	ptr:  [^]u8,
	len:  u32,
	_pad: u32,
}

Mimir_Span :: struct {
	start: u32,
	end:   u32,
}

Mimir_Plugin_Token :: struct {
	kind:  u16,
	_pad:  u16,
	start: u32,
	end:   u32,
}

Mimir_Plugin_Fix_Edit :: struct {
	start:       u32,
	end:         u32,
	replacement: Mimir_Str,
}

Mimir_Plugin_Diag :: struct {
	code:       u16,
	severity:   u8,
	fix_kind:   u8,
	_pad0:      u32,
	span:       Mimir_Span,
	rule_name:  Mimir_Str,
	message:    Mimir_Str,
	fix_desc:   Mimir_Str,
	edits:      [^]Mimir_Plugin_Fix_Edit,
	edit_count: u32,
	_pad1:      u32,
}

Mimir_Plugin_File_View :: struct {
	path:        Mimir_Str,
	src:         Mimir_Str,
	dialect:     u8,
	_pad0:       [3]u8,
	line_count:  u32,
	tokens:      [^]Mimir_Plugin_Token,
	token_count: u32,
	_pad1:       u32,
}

Mimir_Plugin_Info :: struct {
	abi_version:  u32,
	dialect_mask: u32,
	name:         Mimir_Str,
	version:      Mimir_Str,
}

Mimir_Plugin_Emit_Fn :: #type proc "c" (ctx: rawptr, d: ^Mimir_Plugin_Diag)

@(private = "file")
mimir_str :: #force_inline proc "c" (s: string) -> Mimir_Str {
	return Mimir_Str{ptr = raw_data(s), len = u32(len(s))}
}

@(export)
mimir_plugin_info :: proc "c" () -> Mimir_Plugin_Info {
	return Mimir_Plugin_Info{
		abi_version  = MIMIR_PLUGIN_ABI_VERSION,
		dialect_mask = MIMIR_DIALECT_JS | MIMIR_DIALECT_TS | MIMIR_DIALECT_JSX | MIMIR_DIALECT_TSX,
		name         = mimir_str("no-todo-comment"),
		version      = mimir_str("1.0.0"),
	}
}

@(export)
mimir_plugin_lint :: proc "c" (
	file: ^Mimir_Plugin_File_View,
	emit: Mimir_Plugin_Emit_Fn,
	ctx:  rawptr,
) {
	if file == nil || emit == nil || file.src.ptr == nil || file.src.len < 6 {
		return
	}
	src := file.src.ptr[:file.src.len]
	n := len(src)

	i := 0
	for i < n {
		// Skip single/double-quoted strings on the current line.
		if src[i] == '"' || src[i] == '\'' {
			q := src[i]
			i += 1
			for i < n && src[i] != q && src[i] != '\n' {
				if src[i] == '\\' && i + 1 < n {
					i += 2
					continue
				}
				i += 1
			}
			if i < n {
				i += 1
			}
			continue
		}

		// Inspect // line comments for a leading TODO marker.
		if src[i] == '/' && i + 1 < n && src[i + 1] == '/' {
			comment_start := i
			i += 2
			for i < n && (src[i] == ' ' || src[i] == '\t') {
				i += 1
			}
			is_todo :=
				i + 4 <= n &&
				src[i] == 'T' &&
				src[i + 1] == 'O' &&
				src[i + 2] == 'D' &&
				src[i + 3] == 'O' &&
				(i + 4 == n || src[i + 4] == ':' || src[i + 4] == ' ' || src[i + 4] == '\t' || src[i + 4] == '\r' || src[i + 4] == '\n')

			for i < n && src[i] != '\n' && src[i] != '\r' {
				i += 1
			}
			comment_end := i

			if is_todo {
				edit := Mimir_Plugin_Fix_Edit{
					start       = u32(comment_start),
					end         = u32(comment_end),
					replacement = mimir_str(""),
				}
				d := Mimir_Plugin_Diag{
					code       = 18001,
					severity   = MIMIR_SEVERITY_WARN,
					fix_kind   = MIMIR_FIX_SAFE,
					span       = Mimir_Span{start = u32(comment_start), end = u32(comment_end)},
					rule_name  = mimir_str("plugin/no-todo-comment"),
					message    = mimir_str("unresolved TODO comment"),
					fix_desc   = mimir_str("remove TODO comment"),
					edits      = &edit,
					edit_count = 1,
				}
				emit(ctx, &d)
			}
			continue
		}

		i += 1
	}
}
```

### Registering, Configuring & Suppressing the Plugin

```toml
# mimir.toml
[lint]
type_aware = true
typos = true
unused = true
entry_points = []
ignore_words = []
plugins = [".mimir/plugins/no_todo_comment.odin"]
warnings_as_errors = false
```

```ts
// mimir-lint-disable-next-line plugin/no-todo-comment -- tracked in issue #42
// TODO: migrate legacy endpoint
```

Run `mimir lint` (or `mimir lint --only plugins`) to compile, cache, and execute the plugin; run `mimir lint --fix` to apply its `.Safe` fix.

## 5. Testing Plugins (`*_test.odin` — Required Practice)

- **Automatic `X17101` exemption:** Any file under `.mimir/plugins/` ending in `_test.odin` (e.g., `.mimir/plugins/no_todo_comment_test.odin` or `.mimir/plugins/no_todo_comment/no_todo_comment_test.odin`) is automatically ignored by the unregistered-plugin guard (`X17101`), so unit tests stay version-controlled right beside their plugin without registering them in `[lint].plugins`.
- **Package layout for `odin test`:** `odin test <dir>` compiles all `.odin` and `*_test.odin` files in `<dir>` as one package. Place each plugin + its `*_test.odin` in its own subdirectory (e.g., `.mimir/plugins/no_todo_comment/`) or share a single package name across `.mimir/plugins/` when running `odin test`.
- **Mandatory test checklist (before marking a plugin complete):**
  1. **Positive cases:** Assert exact 0-based byte spans (`start`, `end`), `code`, `severity`, `rule_name`, and `message`.
  2. **Negative / false-positive guards:** Test string literals, comments, embedded `<script>`/`<style>` blocks, nested expressions, and non-matching dialects to prove zero false positives.
  3. **Auto-fix verification:** Assert `fix_kind`, `edit.start <= edit.end <= u32(len(src))`, exact replacement text, and that applying the edit yields the expected output.
  4. **E2E host verification:** Run `mimir validate && mimir lint --only plugins --json` against a real fixture to verify compilation, C-ABI layout, dialect filtering, and suppression behavior.

### Minimal `<rule>_test.odin` Template (In-Memory C-ABI Harness)

```odin
package mimir_plugin_no_todo

import "base:runtime"
import "core:strings"
import "core:testing"

@(private = "file")
Captured_Diag :: struct {
	code:      u16,
	severity:  u8,
	fix_kind:  u8,
	start:     u32,
	end:       u32,
	rule_name: string,
	message:   string,
	edit_cnt:  u32,
	edit_s:    u32,
	edit_e:    u32,
	edit_repl: string,
}

@(private = "file")
Capture_Ctx :: struct {
	alloc: runtime.Allocator,
	items: [dynamic]Captured_Diag,
}

@(private = "file")
capture_emit :: proc "c" (raw_ctx: rawptr, d: ^Mimir_Plugin_Diag) {
	if raw_ctx == nil || d == nil {
		return
	}
	context = runtime.default_context()
	c := (^Capture_Ctx)(raw_ctx)
	clone_mstr :: proc(ms: Mimir_Str, a: runtime.Allocator) -> string {
		if ms.ptr == nil || ms.len == 0 {
			return ""
		}
		s, _ := strings.clone(string(ms.ptr[:ms.len]), a)
		return s
	}
	rec := Captured_Diag{
		code      = d.code,
		severity  = d.severity,
		fix_kind  = d.fix_kind,
		start     = d.span.start,
		end       = d.span.end,
		rule_name = clone_mstr(d.rule_name, c.alloc),
		message   = clone_mstr(d.message, c.alloc),
		edit_cnt  = d.edit_count,
	}
	if d.edits != nil && d.edit_count > 0 {
		rec.edit_s = d.edits[0].start
		rec.edit_e = d.edits[0].end
		rec.edit_repl = clone_mstr(d.edits[0].replacement, c.alloc)
	}
	_, _ = append(&c.items, rec)
}

@(test)
test_no_todo_comment :: proc(t: ^testing.T) {
	alloc := context.allocator
	info := mimir_plugin_info()
	testing.expect_value(t, info.abi_version, MIMIR_PLUGIN_ABI_VERSION)

	run_case :: proc(src: string, dialect: u8, a: runtime.Allocator) -> Capture_Ctx {
		ctx := Capture_Ctx{alloc = a, items = make([dynamic]Captured_Diag, 0, 4, a)}
		path := "fixture.ts"
		view := Mimir_Plugin_File_View{
			path    = Mimir_Str{ptr = raw_data(path), len = u32(len(path))},
			src     = Mimir_Str{ptr = raw_data(src), len = u32(len(src))},
			dialect = dialect,
		}
		mimir_plugin_lint(&view, capture_emit, &ctx)
		return ctx
	}
	destroy_ctx :: proc(ctx: ^Capture_Ctx) {
		for item in ctx.items {
			delete(item.rule_name, ctx.alloc)
			delete(item.message, ctx.alloc)
			delete(item.edit_repl, ctx.alloc)
		}
		delete(ctx.items)
	}

	// Positive case: flags TODO comment with exact byte span and safe removal edit.
	pos := run_case("const a = 1;\n// TODO: fix me\n", 2, alloc)
	defer destroy_ctx(&pos)
	testing.expect_value(t, len(pos.items), 1)
	if len(pos.items) == 1 {
		testing.expect_value(t, pos.items[0].code, u16(18001))
		testing.expect_value(t, pos.items[0].severity, MIMIR_SEVERITY_WARN)
		testing.expect_value(t, pos.items[0].start, u32(13))
		testing.expect_value(t, pos.items[0].end, u32(28))
		testing.expect_value(t, pos.items[0].edit_cnt, u32(1))
		testing.expect_value(t, pos.items[0].edit_s, u32(13))
		testing.expect_value(t, pos.items[0].edit_e, u32(28))
		testing.expect_value(t, pos.items[0].edit_repl, "")
	}

	// Negative / false-positive guard: string literal containing "// TODO" must not trigger.
	neg := run_case("const s = \"// TODO: not a comment\";\n", 2, alloc)
	defer destroy_ctx(&neg)
	testing.expect_value(t, len(neg.items), 0)
}
```

Run unit tests and E2E validation:
```bash
odin test .mimir/plugins/ -define:ODIN_TEST_FAIL_ON_BAD_MEMORY=true
mimir validate && mimir lint --only plugins --json
```
