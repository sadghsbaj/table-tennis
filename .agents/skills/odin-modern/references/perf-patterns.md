# Odin & Mimir Empirically Verified Performance Patterns

- **Verified Against:** `odin dev-2026-12` on ARM64 Linux (Raspberry Pi 5, 4C) and x86_64 Linux (Ryzen 5 7600, 6C/12T) across `packages/core`, `packages/check`, `packages/fmt`, `packages/astro`, `packages/html`, `packages/css`, `packages/json`, `packages/xml`, `packages/yaml`, `packages/md`, `packages/svelte`.
- **Policy (Zero Folklore):** Every pattern below was verified by `perf`, `objdump`, and A/B benchmarks on real workloads and conformance corpora. Do **not** add speculative advice, unmeasured heuristics, or stale absolute throughput numbers here. Always record **Applicability & Caveats** alongside every pattern so later work never misapplies a shortcut.

---

## 1. Engineering Discipline: Day-1 Architecture Checklist & Profile-Guided Tuning

1. **Day-1 Defaults (build right from line 1 — zero extra complexity, prevents expensive later rewrites):**
   - **Memory & data layout:** Arena-backed AST/IR (`mimir:arena`), reusable per-worker `scratch_arena: ^arena.Arena = nil` for multi-file passes (P11), zero-copy source slices, descending-alignment struct field packing (`#assert(size_of(...))`), flat primary unions (`<= 16 B`), and value-inlined slices (`[]T` instead of `[]^T`) for small uniform elements.
   - **Calling convention & cold isolation:** Design hot engine passes (arena bump, lexer, parser, IR emitter, lint/format hot loops) as `proc "contextless"` from day 1; isolate `runtime.default_context()`, error emission, OOM, and rare fallbacks into `@(cold) #force_no_inline` helpers so hot frames stay small and L1i-friendly.
   - **Common-case structure:** Provide simple 0/1-element fast paths, dense `@(rodata) [256]u8` dispatch LUTs over long `if/else` chains, stack-backed `Scratch($T)` buffers for recursive lists, `skip_module_record = true` for embedded parsers, and `Embedded_Session` reuse for embedded expressions.
2. **Micro-optimizations ONLY after correctness gates pass (`perf` + `objdump` guided):**
   - Do **not** complicate a new parser/pass with `= ---`, manual `alloc_uninit` writes, branchless `cmove` tricks, or fused SIMD before unit, conformance, fuzz, leak-tracking, and ASan tests are green.
   - Once green, profile with `perf` + `objdump` on both ARM64 and x86_64 and target the actual top hotspots. Re-run the full verification gate (including ASan + tight-arena OOM + corpus tests) after every optimization round.

---

## 2. Verified Hot-Path Patterns

### P1. Avoid Hidden Stack `memset` from `map` Fields or Large Cold Locals
- **Symptom:** Unexpected `__memset_*` samples (3–6%+) inside hot per-tag or per-node procedures, even when a local struct is declared with `= ---`.
- **Root cause:** Embedding a `map[K]V` value directly inside a stack struct (e.g., an inline-plus-overflow duplicate tracker like `Seen_Attrs`) causes LLVM/Odin to emit a full-struct `memset` on entry (observed: 304 B `memset` on every tag in `parse_tag_attrs`). Similarly, large cold option/diagnostic structs initialized inside a hot loop inflate stack setup.
- **Pattern:**
  - Keep overflow maps as a cold pointer (`overflow: ^map[K]V = nil`) allocated in the arena only when the inline capacity is exceeded, and move the overflow/map logic to `@(cold) #force_no_inline` helpers.
  - Keep `inline_buf: [N]T` in a plain POD struct (`= ---`, explicitly setting `inline_len = 0` and `overflow = nil`).
  - Move cold fallback/diagnostic paths into `@(cold) #force_no_inline` procs.
- **Caveats & when NOT to apply:**
  - **Never** rely on `= ---` without verifying via `objdump` that no `memset` was emitted AND that no uninitialized slot can ever be read before `inline_len` advances.
  - If the procedure can be called recursively (e.g., nested JSX inside attribute expressions), keep the inline buffer on the stack (not as a single shared field on `Parser`) so re-entrancy stays sound.

### P2. Stack-Backed `Scratch($T)` Instead of `[dynamic]T` for Recursive Parser Buffers
- **Symptom:** High samples in `runtime::_resize_dynamic_array`, `runtime::append_elem`, and `arena::_allocator_proc` inside recursive element/attribute/list parsers.
- **Root cause:** Calling `resize(&dyn_arr, base)` to pop back to a frame watermark invokes `runtime::_resize_dynamic_array` on every node; `append(&dyn_arr, x)` routes through `mem.Allocator` (`_allocator_proc`) on growth and emits runtime call overhead even when capacity suffices.
- **Pattern:**
  - Use a lightweight `Scratch($T) :: struct { data: [^]T, len: int, cap: int }` backed initially by an uninitialized stack array (`[32]Open_Entry = ---`, `[64]Node = ---`, `[16]Attr_Item = ---`) in the top-level `parse()` entry point.
  - `#force_inline scratch_push`: `if intrinsics.likely(n < s.cap) { s.data[n] = val; s.len = n + 1; return true }` with `@(cold) #force_no_inline _scratch_push_grow` spilling to `arena.alloc_slice(p.a, T, max(s.cap * 2, 32))`.
  - `#force_inline scratch_truncate`: `s.len = base` (single store, zero runtime call).
- **Caveats & when NOT to apply:**
  - Stack-backed slices must **never escape** `parse()` — always clone the final slice into the arena (`clone_nodes` / `clone_attrs`) before truncating.
  - Keep initial stack arrays modest (a few KiB total) so deeply nested host calls or constrained stacks stay safe; rely on the arena spill for deep/huge inputs (verify with 1500+ nesting depth fuzz tests + ASan).
  - For tiny files (e.g., 100–200 B fixtures), stack backing beats `non_zero_reserve` in the arena because it avoids per-file upfront arena allocations.

### P3. Reuse Heavy Embedded Parser Sessions (`Embedded_Session` + Re-Entrancy Chaining)
- **Symptom:** Heavy stack zeroing / init overhead when a host language (Astro, Svelte, Vue, HTML) parses many short `{expr}` snippets via `js_parser.parse_expression_prefix`.
- **Root cause:** Each standalone `parse_expression_prefix` call initializes a full ~1.8 KB `Parser` + `Lexer` (`Module_Record_Builder`, `Trivia_Builder`, `Parse_State`). Worse, a single non-reentrant reusable session falls back to full stack-local `Parser` init whenever a `host_primary_expr_hook` nests markup inside `{items.map(() => <Card .../>)}`.
- **Pattern:**
  - Use `mimir:parser.Embedded_Session` (`embedded_session_init` lazily once per file, `embedded_session_parse_expression_prefix` per expression) with `skip_module_record = true`.
  - Rely on `Embedded_Session.nested` lazy chaining so nested markup-in-JS-in-markup expressions also reuse arena-allocated sessions.
  - Gate lexer host-stop checks on the rare trigger bytes (e.g., `'{'`, `'}'`, `'<'`) so ~98% of tokens stay on the inlined fast path.
- **Caveats & when NOT to apply:**
  - `Embedded_Session` is strictly **single-threaded per file** and owns a reference to `host_sf` and `arena` — never share one across threads or across arena resets.
  - `embedded_session_parse_expression_prefix` intentionally skips resetting/returning `present_kinds` because `Prefix_Expr_Result` does not expose `Program.present_kinds`. Do **not** reuse this shortcut for full-program parsing where `Program.present_kinds` invariants are required.
  - When resetting a reused `Parse_State`, conditionally clear only containers with `len(c) > 0` to avoid empty-map clearing overhead while never leaking stale state between expressions.

### P4. Direct In-Place Arena Writes (`alloc_uninit`) & Inline Small-Slice Copy
- **Symptom:** High `__memmove_*` overhead in AST-heavy parsers even with bump arena allocation.
- **Root cause:**
  1. Constructing an 80–128 B struct literal on the stack and passing it by value to a generic `alloc_node(p, Foo{...})` causes stack construction + copy into the arena.
  2. Calling `copy(dst, src)` (`memmove@GLIBC` via PLT) for 1–4 element slices (the ~90% common case for HTML/Astro/Svelte `attrs` and `children`) pays PLT + dispatch overhead for 16–64 bytes.
- **Pattern:**
  - Allocate with `arena.alloc_uninit(p.a, T)` via a `#force_inline` helper and write every field directly onto the returned `^T`.
  - For tiny slice clones (`n <= 4`), use a direct `for i in 0 ..< n { dst[i] = items[i] }` loop; use `copy(dst, items)` for `n > 4`.
- **Caveats & when NOT to apply:**
  - **CRITICAL (`arena.reset` dirty memory):** `arena.alloc_uninit` does **NOT** zero memory after `arena.reset()`. Every single field of `T` **MUST** be explicitly assigned on every code path; forgetting even one `bool` or pointer field introduces silent state-reuse bugs that only surface on arena reuse! Verify by running multi-iteration arena-reuse tests and fuzzing with `arena.reset()`.
  - If a struct has many rarely-set optional fields (e.g., `Document`, `Script_Block`, `Style_Block` parsed once per file), prefer zero-initialized `arena.alloc` / `alloc_clone` for safety — only use `alloc_uninit` field-by-field on proven high-frequency nodes (`Text`, `Element`, `Component`, `Attribute`, `Directive`, `Expression`).

### P5. Single-Pass Scanning, `@(rodata)` 256-Byte LUTs & Fused SIMD Flags
- **Symptom:** Repeated rescans of the same bytes (tag/attr name scan + uppercase scan + colon/hyphen scan; text scan + entity decode scan; closing-tag peek + closing-tag re-consume; regex-vs-division state tracking on every identifier).
- **Root cause:** Multiple linear passes over short slices add branch mispredictions, function calls, and extra memory reads.
- **Pattern:**
  - Combine stop checks and character-class flags (`TAG_STOP`, `ATTR_STOP`, `UPPER`, `COLON`, `DOT`, `HYPHEN`) into a single compile-time `@(rodata) [256]u8` LUT (`'A' ..= 'Z' = FLAG_UPPER`, etc. — note `@(rodata)` requires a constant initializer in Odin, not a proc call).
  - Track rare-path triggers (`&` or `\r` for HTML entity decoding, `\` for string escapes) inside the same 16-byte SIMD scan loop using masked `extract_msbs` before the stop lane (`(u16(1) << tz) - 1`), skipping entity decoding completely when clean.
  - Consume matching top-of-stack closing tags directly when detected instead of rewinding and re-scanning.
  - For rare disambiguations (e.g., JS regex vs division `/` in frontmatter/`<script>` scanners), use **lazy backward inspection** only when a lone `/` is actually encountered instead of tracking token state on every identifier.
  - Guard common fast exits (`>` / `/>` with zero attrs, immediate `=` after attr name, immediate `"` / `'` / `{` after `=`, immediate `>` after attr value) to bypass whitespace-skipping calls.
- **Caveats & when NOT to apply:**
  - Double-check SIMD boundary handling for the **exact stop byte** vs bytes *before* the stop byte (when `tz == 0`, `(u16(1) << 0) - 1 == 0`, so never mask in the stop byte itself!).
  - When a fast path skips `decode_html_entities`, verify that **both** `&` and `\r` (CRLF normalization per WHATWG HTML spec) trigger the decode path!
  - Always handle EOF and `< 16` trailing bytes identically in the scalar tail loop.

### P6. Struct Field Packing & Padding Hygiene
- **Symptom:** Bloated arena footprint and lower L1/L2 cache density for high-frequency AST/IR structs.
- **Root cause:** Mixing `bool`/`u8` flags between 8-byte pointers/slices/strings wastes 7 bytes per gap.
- **Pattern:** Order fields descending by alignment (16 B slices/strings → 8 B pointers/spans → 4 B IDs/u32 → 2 B → 1 B enums/bools/bit_sets) and pin hot header/union layouts with compile-time `#assert(size_of(...) == ...)` and `#assert(offset_of(...) == ...)`.
- **Caveats:** Only pack fields that belong together logically; avoid sacrificing clarity on cold once-per-program config structs.

### P7. OS I/O, Resolver Caching & Concurrency Scaling (`packages/check` & CLI Tools)
- **Symptom:** Cold-CLI wall time dominated by serial syscalls (`statx`, `readlink`, `open`+`fstat`+`alloc`), directory traversal, or dynamic array growth in binder/symbol tables; diminishing or negative returns from spawning SMT worker threads.
- **Pattern:**
  - **Small-file stack read buffer (8 KiB):** Read typical source files into an 8 KiB buffer first to avoid an extra `stat` + exact-size allocation syscall pair, with a clean fallback loop for files `>= 8 KiB` and short reads/errors.
  - **Linux `getdents` + `d_type`:** Avoid per-entry `stat` during directory globbing when `d_type` is known (`DT_REG`/`DT_DIR`).
  - **Positive path / VFS caching:** Reuse discovered project file paths during module resolution when bound to the same immutable snapshot/VFS.
  - **Pre-reserve binder/checker arrays** using bounded heuristics from file/AST size.
  - **Linux Arena THP (`MADV_HUGEPAGE`):** Opt-in only on large arenas (`>= 2 MiB` committed), automatically disabled under ASan.
  - **Physical-core worker sizing:** For memory-/cache-bound passes (like multi-file typechecking), cap default worker count near physical cores rather than logical SMT threads when scaling saturates.
- **Caveats & when NOT to apply:**
  - **`getdents` / `d_type`:** Filesystems like XFS/OverlayFS return `DT_UNKNOWN`, and symlinks return `DT_LNK` — **always** fall back to `stat` for `DT_UNKNOWN` and `DT_LNK`, and keep portable `core:os` implementations for non-Linux targets (verify `darwin_arm64` cross-check!).
  - **Path caching:** Only valid within a single immutable compilation snapshot / VFS generation; invalidate in watch/LSP mode on FS changes.
  - **THP (`MADV_HUGEPAGE`):** Can increase RSS on small/short-lived CLI runs — keep opt-in and check RSS bounds on 100-file and 500-file workloads.
  - **Worker counts:** Do **not** assume one worker formula fits every pass (CPU-bound parsing scales differently from memory-bound checking). Always measure 1 / 2 / 4 / physical / logical workers on real multi-core hardware.

### P8. `proc "contextless"` on Hot Call Graphs — Isolate `runtime.default_context()` Strictly to `@(cold)`
- **Symptom:** Hidden `context: ^runtime.Context` argument spilled to stack on every recursive parser/lexer call, extra register pressure, larger stack frames, OR unexpected `__tls_get_addr` / 120 B frame setup inside `proc "contextless"` functions.
- **Root cause:** Regular Odin `proc`s pass `context` on every call even when all allocations use explicit arena/allocator pointers. Conversely, writing `context = runtime.default_context()` inside a warm `proc "contextless"` function — or indexing a built-in Odin `map` (`m[k] = v`), which implicitly synthesizes `runtime.default_context()` — emits a `__tls_get_addr` TLS call and ~120 B stack setup on x86_64 (`mrs tpidr_el0` on ARM64).
- **Pattern:**
  - Make hot arena bump allocators, lexer advance loops, and recursive-descent parser call graphs `proc "contextless"`.
  - Keep `context = runtime.default_context()` strictly inside `@(cold) #force_no_inline` error, OOM, slab-growth, or rare fallback procs.
  - Replace warm built-in `map`s inside `proc "contextless"` (e.g., lookahead caches) with small arena-backed open-addressing tables.
  - Audit x86_64 asm (`-target:linux_amd64 -o:speed -build-mode:asm`) to verify zero `__tls_get_addr` / `default_context` calls in hot functions.
- **Caveats & when NOT to apply:**
  - Always verify both ARM64 and x86_64 codegen: removing the hidden `context` arg can shift LLVM inlining thresholds and alter L1i layout; keep large cold handlers `#force_no_inline`.

### P9. AST Layout Compaction: Flat All-Pointer Unions, Value-Inlined Slices & Inlined Common Keys
- **Symptom:** Arena footprint 1.5–2× higher than Rust Oxc and high pointer-chase / allocation count on expression- and property-heavy JS/TS/JSX/TSX code.
- **Root cause:** 24–32 B tagged unions containing mixed value/pointer variants, separate heap allocations for every 1-element slice (`[]Variable_Declarator`, `[]Formal_Parameter`, `[]Binding_Property`), and separately boxed 32 B `Ident_Name` nodes inside `Object_Property` / `Binding_Property` / `Ts_Property_Signature`.
- **Pattern:**
  - Use 16 B all-pointer primary unions (`Expr`, `Stmt`, `Ts_Type`, `Property_Key`, `Ts_Tuple_Elem`) with common-prefix header transmutes gated by a compile-time `MIMIR_SAFE_AST_HEADER` fallback switch (and test both modes).
  - Value-inline dense element structs directly inside slices (`[]Variable_Declarator`, `[]Formal_Parameter`, `[]Template_Element`, `[]Ts_Type_Parameter`, `[]Binding_Property`, `[]Jsx_Attribute_Item`, `[]Jsx_Child`) with 0/1-item direct arena fast paths (`alloc_slice_1`).
  - Inline common `ident_key: Ident_Name` directly in property structs (with `*_key()` accessors) to eliminate thousands of small heap allocations per file.
  - Use a single-branch `_alloc_ast_uninit` fast path backed by a `@(private = "file", thread_local)` OOM sink so callers never emit per-site `if node != nil` branches.
- **Caveats & when NOT to apply:**
  - Value-inlining only pays off when elements are small and uniform; avoid bloating hot union sizes by embedding huge rare variants directly.
  - Pin sizes/offsets with `#assert(size_of(...) == ...)` and verify `MIMIR_SAFE_AST_HEADER=true` plus ASan after every layout change.

### P10. Branchless Keyword PHF, 1-Chunk SIMD Ident/Comment Scans & Lean Parser Frames
- **Symptom:** High branch-miss rate and L1-icache misses in JS/TS/JSX lexers (`match_keyword`, ident scans, block comments) and large parser stack frames.
- **Root cause:**
  - Large first-byte switch/jump-table keyword matchers bloat `_next_token_*` to >7 KiB (spiking L1i misses) or double branch-misses via 25-way indirect jumps when out-of-line.
  - Branchy `if entry.lo == lo && entry.hi_len == hi_len` compiles to a 50/50 `jne` mispredicting on every lowercase identifier/keyword mix.
  - Multi-kilobyte parser functions with large `Small_Buf` locals or duplicate cold branches inflate stack frames and evict hot instructions from L1i.
- **Pattern:**
  - Keep an ultra-compact (~120 B) **inlined, branchless PHF** (`((entry.lo ~ lo) | u64(entry.hi_len ~ hi_len)) == 0` → `cmove`) with branchless 16 B-guarded `LO_MASK`/`HI_MASK` loads when `start + 16 <= n`.
  - Use a unified 1-chunk 16 B SIMD scan for `[a-zA-Z0-9_$]` identifiers, `[ \t\r\n]` whitespace, and exact-`*/` block comments (NEON 4-bit nibble `shrn` on ARM64, `pmovmskb`+`tzcnt` on x86_64).
  - Split hot fast paths (0/1-element lists, plain `.Ident` declarators, simple `<Tag attr="v">`) from `#force_no_inline` multi/slow helpers so hot frames stay ≤ 48–128 B, and use dense `@(rodata) [256]u8` dispatch LUTs for statements/LHS/leaf-stop checks.
- **Caveats & when NOT to apply:**
  - Never add a 4-byte scalar peel before 16 B SIMD ident scans on x86_64: realistic TS identifiers exceed 5 bytes and fall through to a non-inlined SIMD call, adding instructions and branch-misses.

### P11. Reusable Per-Worker `scratch_arena` (`temp_begin`/`temp_end` + Aliasing Guards)
- **Symptom:** Fast user-space CPU execution (high IPC, low user cycles) paired with 50–60% kernel `sys` time and tens of thousands of `minor-faults` in multi-file CLI passes or repeated library invocations — especially pronounced on fast x86_64 CPUs (Zen 4) where CPU time drops 3× vs. ARM64 while per-call `mmap` + zero-page faults + `munmap` stays constant.
- **Root cause:** Creating and destroying a fresh `arena.Growing_VM` (and/or freeing >128 KiB glibc output buffers) inside every per-file entry point (`format_*`, `lint_*`, `transform_*`) forces 4,000–7,000 kernel zero-page faults per 400–500 KiB file (`perf stat` on Ryzen 5 7600: `fmt_css_400k` spent 96.3 ms `sys` / 68,377 minor faults vs. 82.0 ms `user`; `fmt_tsx_500k` spent 140.3 ms `sys` / 112,603 minor faults vs. 104.7 ms `user`).
- **Pattern:**
  - Accept an optional `scratch_arena: ^arena.Arena = nil` on per-file engine entry points (and internal printer/IR passes), keeping `nil` as a safe self-contained default.
  - Inside the entry point, guard against aliasing (`scratch_arena != nil && scratch_arena != out_arena && (diags == nil || diags.allocator.data != rawptr(scratch_arena)) && (out_arena != nil || alloc.data != rawptr(scratch_arena))`), then bracket temporary AST/IR/buffer work with `tmp := arena.temp_begin(scratch_arena)` and `defer arena.temp_end(tmp)` (never calling `arena.destroy` on a borrowed scratch arena).
  - Always deep-clone any surviving diagnostics (`diag.bag_merge_cloned`) and copy/emit final outputs into `out_arena`/`alloc` **before** `arena.temp_end(tmp)`.
  - For nested/recursive embedded calls (e.g. `MD -> HTML -> JS/CSS`), use `temp_begin`/`temp_end` or alternate scratch arenas so an inner pass never resets a live parent AST/IR.
  - In multi-file CLI worker pools (`mimir fmt`, `mimir lint`, `mimir build`), initialize **one** `Growing_VM` `scratch_arena` per worker thread, call `arena.reset(&scratch)` between files (~1 ns, 0 syscalls, ~0 minor faults/file), and destroy it once on worker exit.
- **Caveats & when NOT to apply:**
  - **Dirty memory:** Reset/rewound scratch pages contain previous-file bytes. Any `alloc_uninit` struct allocated in a reused scratch arena MUST initialize every field on every path (see P4); always add a multi-iteration reuse + aliasing test under ASan (`make asan`) comparing outputs byte-for-byte against fresh arenas.
  - Do **not** reset a shared arena while ASTs from earlier files must remain live across files (e.g., whole-program typechecking in `packages/check/program`, where ASTs outlive parsing).

---

## 3. Verified Non-Wins & Anti-Patterns (Do Not Repeat)

| Temptation | Empirical Finding in Mimir | Policy |
|---|---|---|
| Switching default builds to `-microarch:native` or `-o:aggressive` | Across all 16 benchmark suites on x86_64 Ryzen 5 7600, median native/speed ratio was **~1.00×** (slight regressions in `regex` 0.93×, `xml` 0.96×, `md` 0.97×; check CLI 500-file neutral). Both `-o:speed` and `-microarch:native` already emit true SIMD (`pmovmskb` / AVX-512 masks) with zero scalarization. | Keep `-o:speed` as the standard benchmark & release baseline. |
| Passing `-no-bounds-check` globally to boost benchmark scores | Unfair comparison against bounds-checked references (Rust/Go) and measured delta on `check` CLI was <1%. | **Never** disable global bounds checks for benchmarks; use scoped `#no_bounds_check` only on small, provably bounds-safe inner scan loops. |
| Benchmarking only on ARM64 (Pi 5) or only on synthetic fixtures | Architecture ratios differ significantly between 4C ARM64 and 6C/12T x86_64 (different IPC, cache, SMT, Go `GOMAXPROCS` scaling). Synthetic workloads can also hide small-file startup/per-file init costs. | Always benchmark on **both** Pi 5 and x86_64 when tuning hot paths, and include real-world multi-file / conformance corpora (e.g., 408 official `.astro` fixtures) alongside 512 KiB throughput workloads. |
| Asymmetric reference benchmarks (e.g., comparing Mimir CSS+JS+HTML against a parser that skips CSS) | Misleads optimization priorities and invalidates comparisons. | Always match feature flags 1:1 with the reference tool in comparison harnesses, and clearly label any asymmetric E2E numbers. |
| Speculative 32/64-token buffered pre-lexing in JS/JSX/TSX | Regressed all 4 workloads on x86_64 (JSX 833→432 MB/s, TSX 480→339 MB/s, JS 410→388 MB/s, TS 450→436 MB/s): JSX mode switches discarded pre-lexed tokens, doubled token memory writes, and bloated L1i via inlined `advance()`. | Keep direct on-demand `advance_*_into` token lexing (`#force_no_inline`); never speculatively pre-lex across context-sensitive modes (JSX, regex, templates). |
| First-byte jump-table `match_keyword` (both inline and `#force_no_inline`) | Inline bloated `_next_token_*` to 7 KiB (4.37M TS L1i misses); out-of-line `#force_no_inline` doubled JS branch-misses (438K→861K, +71.6M cycles) via 25-way indirect jump + call overhead. | Use a compact (~120 B) branchless inlined PHF (`KEYWORD_TABLE`) instead. |
| 4-byte scalar peel before 16 B SIMD identifier scan on x86_64 | Added +134M instructions and +194K branch-misses on TS because most TS identifiers are >5 bytes and fell through to a non-inlined SIMD helper. | Use a single unified 1-chunk 16 B SIMD scan directly on both ARM64 and x86_64. |
| `context = runtime.default_context()` or built-in `map` mutation inside warm `proc "contextless"` functions | Emits a 120 B stack frame + `__tls_get_addr` call on x86_64 on every warm call. | Isolate `runtime.default_context()` strictly inside `@(cold) #force_no_inline` procs and use arena-backed open-addressing tables for warm caches. |

---

## 4. Profiling & Binary Audit Commands (Linux)

```bash
# 1. Cycle hotspot profile (works even under perf_event_paranoid=2)
perf record -e cycles:u -c 100000 -o /tmp/probe.perf.data /tmp/my-bench
perf report -i /tmp/probe.perf.data --stdio --no-children --sort=symbol --percent-limit=0.5 | head -n 40

# 2. User-space callchains (under perf_event_paranoid=2)
perf record -g --user-callchains -e cycles:u -c 100000 -o /tmp/probe-cg.perf.data /tmp/my-bench
perf report -i /tmp/probe-cg.perf.data --stdio --no-children -g graph,0.4,caller --percent-limit=1.0 | head -n 100

# 3. Audit hot functions for hidden memset / memmove / dynamic-array resize calls
objdump -d /tmp/my-bench | awk '
/^0000.*<.*>:/ { fn = $0 }
/call.*<memset|call.*<memmove|call.*<memcpy|call.*_resize_dynamic_array/ {
    if (fn ~ /TARGET_PKG_OR_PROC/) { print fn "  -->  " $0 }
}'
```

---

## 5. Maintaining This Document

When future optimization work uncovers a new reusable Odin/Mimir performance pattern (e.g., in `packages/svelte`, formatter, linter, bundler, or `check/astro`):
1. Verify the root cause via `perf` / `objdump` / `strace` and confirm an A/B win without weakening correctness, spans, diagnostics, or memory safety.
2. Append a compact entry using the **Symptom → Root cause → Pattern → Caveats & when NOT to apply** format.
3. If a suspected optimization turned out to be neutral or harmful, record it in **Section 3 (Verified Non-Wins)** so future agents do not waste cycles rediscovering it.
