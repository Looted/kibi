# @getkibi/lang-swift

The Swift grammar for [`@getkibi/plugin-treesitter`](https://www.npmjs.com/package/@getkibi/plugin-treesitter). It holds data only: the parser WebAssembly and its license and the patches it is built with. It has no code and no install scripts.

```sh
npm install --save-dev @getkibi/plugin-treesitter @getkibi/lang-swift
```

`@getkibi/plugin-treesitter` finds this package next to itself, checks every grammar file's SHA-256 against the digest its own release pins, and refuses the file if the digest differs, so a grammar never runs unless it is the one that release was qualified with. Without this package, Swift files are refused with this install line instead of being skipped. `kibi doctor` names the packs a repository needs.

| File | Extensions | Bytes | SHA-256 |
| --- | --- | --- | --- |
| `tree-sitter-swift.wasm` | `.swift` | 4346391 | `346f02620ff5f3e88c895c19fcf7e685761e4d22259fa6146a685996cf05a1bf` |

The grammar is [`tree-sitter-swift`](https://static.crates.io/crates/tree-sitter-swift/tree-sitter-swift-0.7.4.crate) 0.7.4 from crates.io (SHA-256 `2688c06564afa397313e0db17d140a73e2c6a47f3884794614246167c9dd5dfd`), under the MIT license in `LICENSE`. The npm copy of this version is out of date, so the file is built from the crate with `tree-sitter-cli` 0.26.7 (`tree-sitter build --wasm`). Two changes are needed to build it, one patch makes it read more valid Swift, and all are reproducible:

1. `tree-sitter-swift-0.7.4-wasm-scanner.patch` (in this package) replaces the external scanner's out-of-memory branch, which writes to `stderr` and calls `exit`, with `__builtin_trap()`: a WebAssembly parser has neither. Apply it with `patch -p1`.
2. The crate omits `tree-sitter.json`; the one in `tree-sitter-swift` 0.7.1 on npm is used.
3. `tree-sitter-swift-0.7.4-valid-code.patch` (in this package) changes `src/grammar.json`, after which the parser is generated again with `tree-sitter generate --abi 15 src/grammar.json`. It accepts the empty value `()`, several attributes on one parameter, `sending` before a result type, `~Copyable` constraints in more places and `nonisolated(unsafe)` on a local variable.

With `tree-sitter.json` in the unpacked crate, these steps give the bytes in the table (`PATCHES` is the directory of this package):

```sh
patch -p1 < "$PATCHES/tree-sitter-swift-0.7.4-wasm-scanner.patch"
patch -p1 < "$PATCHES/tree-sitter-swift-0.7.4-valid-code.patch"
tree-sitter generate --abi 15 src/grammar.json
tree-sitter build --wasm -o tree-sitter-swift.wasm
```

crates.io records that the crate was packaged from a modified checkout of commit [171fa3bc3432](https://github.com/alex-pinkus/tree-sitter-swift/commit/171fa3bc343233fe07f5e17205aaada33d778825), so the crate checksum, not the commit, identifies the source.

The query `@getkibi/plugin-treesitter` uses for Swift is recorded in its `catalog.json`: kibi-authored declaration query; the upstream tags.scm misses qualified extensions and captures local properties.
