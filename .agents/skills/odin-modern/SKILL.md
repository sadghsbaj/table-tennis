---
name: odin-modern
description: >-
  Version-aware, compiler-verified Odin development guide pinned to this repository's
  installed toolchain (dev-2026-12, ARM64 Linux). Use whenever writing, reviewing,
  refactoring, benchmarking, or debugging Odin (.odin) code, compiler/vet flags,
  core:/base: APIs, arenas, SIMD, SoA, or tests in mimir.
---

# Odin Modern Development & Verification Runbook

Treat the active compiler (`odin version` / `odin root`) as the primary source of truth. Never guess outdated `core:` signatures or pre-2026 syntax from memory.

## 1. Ground Truth & API Discovery (Before Writing Code)

```bash
odin version
odin root                        # Resolves active base/, core/, vendor/ root
odin doc core:<pkg> -short       # Compact installed API summary
odin help <check|build|test>     # Exact flags for active compiler
```

When unsure about a syntax detail, attribute, or stdlib signature:
1. Check [dev-2026-12 verified reference](./references/dev-2026-12.md).
2. Read the installed source under `$(odin root)/{base,core}/<pkg>/`.
3. If still uncertain, compile/run a minimal throwaway probe in `/tmp/odin-probe` with the project's exact strict flags, then delete `/tmp/odin-probe`.

## 2. Mandatory Project Quality Gates (`dev-2026-12`)

### Strict Static Check (Odin's Built-In Linter)
Prefer the repository Makefile gates (`make check`, `make test`, `make asan`, `make verify`, optionally scoped with `PKG=<name>`). Under the hood, run on every modified package (and across packages via `-workspace`) with `-collection:mimir=packages/core`:

```bash
# Single library package (no main)
odin check <pkg-dir> -no-entry-point -collection:mimir=packages/core \
  -vet -vet-using-param -vet-tabs -vet-uninitialized -vet-nil-deref -vet-atomic-access \
  -strict-style -disallow-do -warnings-as-errors

# Multi-package workspace (+ unused procedure detection on named packages)
odin check <dir1> <dir2> -workspace -no-entry-point -collection:mimir=packages/core \
  -vet -vet-using-param -vet-tabs -vet-uninitialized -vet-nil-deref -vet-atomic-access \
  -vet-unused-procedures -vet-packages:<pkg1>,<pkg2> \
  -strict-style -disallow-do -warnings-as-errors
```

- Put `#+vet explicit-allocators` at the top of core library files (`-vet-explicit-allocators` is NOT a CLI flag).
- Note: `-vet-unused-procedures` flags public library procs if checked standalone with `-no-entry-point`; use it only on `-workspace` runs that include callers/tests.

### Test & Memory-Safety Gate
```bash
# Standard test run (fails immediately on ANY leak or bad free)
odin test <pkg-dir> -collection:mimir=packages/core \
  -vet -vet-using-param -vet-tabs -vet-uninitialized -vet-nil-deref -vet-atomic-access \
  -strict-style -disallow-do -warnings-as-errors \
  -define:ODIN_TEST_FAIL_ON_BAD_MEMORY=true -define:ODIN_TEST_FANCY=false

# AddressSanitizer lane (catches stack/global OOB + base:sanitizer arena poisoning)
odin test <pkg-dir> -collection:mimir=packages/core -sanitize:address \
  -vet -vet-using-param -vet-tabs -vet-uninitialized -vet-nil-deref -vet-atomic-access \
  -strict-style -disallow-do -warnings-as-errors \
  -define:ODIN_TEST_FAIL_ON_BAD_MEMORY=true -define:ODIN_TEST_FANCY=false
```

- **Never** pass `-default-to-panic-allocator` to `odin test` (`core:testing` runner allocates on startup). To prove zero implicit `context.allocator` use in tests, combine `#+vet explicit-allocators` with locally scoped `context.allocator = runtime.panic_allocator()` inside the test proc (or use a dedicated `odin run` harness).

## 3. High-Frequency Guardrails (AI Hallucination Prevention)

Read [dev-2026-12 verified reference](./references/dev-2026-12.md) for full signatures and verified idioms. Key traps to avoid:
- **`core:os`**: `core:os/old` and `core:os/os2` do **not** exist. All allocating `os.*` procs require an explicit non-defaulted `allocator` and return `os.Error` (e.g., `os.read_entire_file(path, allocator) -> ([]byte, os.Error)`).
- **`base:runtime.Type_Info`**: `ti.variant` holds **pointer** variants (`case ^runtime.Type_Info_Struct:`).
- **`core:mem/virtual.Arena`**: Set `arena.flags = {.Single_Thread}` for single-threaded compiler arenas; always read `virtual.arena_total_used(&arena)` (never stale `arena.total_used`); `virtual.arena_trim(&arena, keep)` requires explicit `keep: uint`.
- **`core:testing`**: `testing.expect_value(t, actual, expected)` takes **actual first, expected second**; there is no `testing.log`/`testing.error` (use `core:log`).
- **Modern `dev-2026-12` data-oriented features to prefer**:
  - Wide array-backed `bit_set`: `bit_set[Ast_Kind; [4]u64]` (native 256-bit set, `size_of == 32`).
  - Inline fixed-capacity dynamic arrays: `[dynamic; N]T` and `#soa[dynamic; N]T` (replaces `Small_Array`).
  - Same-line `#soa_split` field flag (`#soa_split span: Span,`).
  - `#no_alias` on hot slice/string/dynamic-array parameters.
  - `map_entry`, `non_zero_make`/`non_zero_append`, `virtual.new`/`virtual.make`.

## 4. Hot-Path Performance Guardrails (Empirically Verified in Mimir)

Read [empirically verified performance patterns](./references/perf-patterns.md) before writing or optimizing hot-path parsers, scanners, checkers, formatters, or linters. Core defaults to apply from line 1 (and exact caveats to respect):
- **Correctness first, micro-tuning second:** Get unit, conformance, fuzz, leak, and ASan gates green before `perf`/`objdump`-driven micro-optimizations.
- **No hidden stack `memset`s:** Never put a `map` value directly inside a hot stack struct (causes full-struct `memset` even with `= ---`); keep overflow maps behind a cold `^map` pointer.
- **No `[dynamic]` arrays for recursive parser scratches/stacks:** `resize(&arr, base)` calls `runtime::_resize_dynamic_array` on every node; use a stack-backed `Scratch($T)` with 1-instruction `s.len = base` truncation and cold arena spill.
- **Reuse heavy embedded sessions:** Use `mimir:parser.Embedded_Session` (with `skip_module_record = true` and `nested` re-entrancy chaining) instead of per-expression `parse_expression_prefix` (~1.8 KB init each).
- **In-place arena writes & small-slice copies:** On proven hot AST nodes, write fields directly into `arena.alloc_uninit` (ONLY when every field is assigned — `arena.reset()` reuses dirty memory!), and use an inline loop for `n <= 4` slice copies instead of glibc `memmove`.
- **Single-pass scanning:** Use compile-time `@(rodata) [256]u8` flag LUTs and fuse `&`/`\r`/escape tracking into SIMD stop scans.
- **Fair profiling discipline:** Verify hot procs with `perf` + `objdump` (zero unexpected `memset`/`_resize_dynamic_array`), benchmark at default `-o:speed` (never global `-no-bounds-check`), and append new empirically verified patterns (with caveats) to [perf-patterns.md](./references/perf-patterns.md).

## 5. Verification Checklist Before Finishing Any Odin Edit
1. Strict `odin check` passes with zero errors and zero warnings (`-warnings-as-errors`).
2. `odin test` passes with `-define:ODIN_TEST_FAIL_ON_BAD_MEMORY=true` (zero leaks, zero bad frees).
3. Hot-path / memory-sensitive packages pass `-sanitize:address` and explicit-allocator checks.
4. No stray temp files or probe directories left behind.
