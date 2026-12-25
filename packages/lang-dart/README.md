# @getkibi/lang-dart

The Dart grammar for [`@getkibi/plugin-treesitter`](https://www.npmjs.com/package/@getkibi/plugin-treesitter). It holds data only: the parser WebAssembly and its license. It has no code and no install scripts.

```sh
npm install --save-dev @getkibi/plugin-treesitter @getkibi/lang-dart
```

`@getkibi/plugin-treesitter` finds this package next to itself, checks every grammar file's SHA-256 against the digest its own release pins, and refuses the file if the digest differs, so a grammar never runs unless it is the one that release was qualified with. Without this package, Dart files are refused with this install line instead of being skipped. `kibi doctor` names the packs a repository needs.

| File | Extensions | Bytes | SHA-256 |
| --- | --- | --- | --- |
| `tree-sitter-dart.wasm` | `.dart` | 1462219 | `03baede3d316d4d42f2f6ebff3cbdf512278f5a6ce715e174ac06dbfe43e3f7e` |

The grammar is [`tree-sitter-dart`](https://static.crates.io/crates/tree-sitter-dart/tree-sitter-dart-0.3.0.crate) 0.3.0 from crates.io (SHA-256 `973ff905142c61200ef0bf5e226f03a5f20a9a7d3a0ae2c4c86cdb42f98b63eb`), under the MIT license in `LICENSE`. The crate was built from [4928e18ce0c6](https://github.com/nielsenko/tree-sitter-dart/commit/4928e18ce0c6a11ebd2bfb9db3766c70b17ad4dc). The npm copies of this grammar are older or broken, so the file is built from the crate with `tree-sitter-cli` 0.26.7 (`tree-sitter build --wasm`).

The query `@getkibi/plugin-treesitter` uses for Dart is recorded in its `catalog.json`: definitions of the crate's queries/tags.scm except enum values, extended by Kibi; no references.
