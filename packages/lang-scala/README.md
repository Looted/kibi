# @getkibi/lang-scala

The Scala grammar for [`@getkibi/plugin-treesitter`](https://www.npmjs.com/package/@getkibi/plugin-treesitter). It holds data only: the parser WebAssembly and its license. It has no code and no install scripts.

```sh
npm install --save-dev @getkibi/plugin-treesitter @getkibi/lang-scala
```

`@getkibi/plugin-treesitter` finds this package next to itself, checks every grammar file's SHA-256 against the digest its own release pins, and refuses the file if the digest differs, so a grammar never runs unless it is the one that release was qualified with. Without this package, Scala files are refused with this install line instead of being skipped. `kibi doctor` names the packs a repository needs.

| File | Extensions | Bytes | SHA-256 |
| --- | --- | --- | --- |
| `tree-sitter-scala.wasm` | `.scala`, `.sc` | 4750501 | `76bb6f36f0a8c11ab8bb2e27774d4819b68c71187b25b40113de7e7e87822b74` |

The grammar is [`tree-sitter-scala`](https://static.crates.io/crates/tree-sitter-scala/tree-sitter-scala-0.26.15.crate) 0.26.15 from crates.io (SHA-256 `c5b7977ba9e6f0747363d02815f94b85156fce0ac60a9a66fc84b27d97e0122f`), under the MIT license in `LICENSE`. The crate was built from [2fa089df25c3](https://github.com/tree-sitter/tree-sitter-scala/commit/2fa089df25c34d701f8cf1a3182c1cb6e5db72b3). The npm copies of this grammar are older or broken, so the file is built from the crate with `tree-sitter-cli` 0.26.7 (`tree-sitter build --wasm`).

The query `@getkibi/plugin-treesitter` uses for Scala is recorded in its `catalog.json`: definitions of the crate's queries/tags.scm except packages and plain enum cases, extended by Kibi; no references.
