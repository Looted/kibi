# @getkibi/lang-gdscript

The GDScript grammar for [`@getkibi/plugin-treesitter`](https://www.npmjs.com/package/@getkibi/plugin-treesitter). It holds data only: the parser WebAssembly and its license. It has no code and no install scripts.

```sh
npm install --save-dev @getkibi/plugin-treesitter @getkibi/lang-gdscript
```

`@getkibi/plugin-treesitter` finds this package next to itself, checks every grammar file's SHA-256 against the digest its own release pins, and refuses the file if the digest differs, so a grammar never runs unless it is the one that release was qualified with. Without this package, GDScript files are refused with this install line instead of being skipped. `kibi doctor` names the packs a repository needs.

| File | Extensions | Bytes | SHA-256 |
| --- | --- | --- | --- |
| `tree-sitter-gdscript.wasm` | `.gd` | 292506 | `a488c2cd22243aee8108bea33bed646cf871a045b156f1f1cb0138c542131fbc` |

The grammar is [`tree-sitter-gdscript`](https://registry.npmjs.org/tree-sitter-gdscript/-/tree-sitter-gdscript-6.1.0.tgz) 6.1.0, built from [d2a0ee914d29](https://github.com/PrestonKnopp/tree-sitter-gdscript/commit/d2a0ee914d297b873a40dd4596bd1f7157ebc52b), under the MIT license in `LICENSE`. The npm tarball ships no WebAssembly, so this file was built from it with `tree-sitter-cli` 0.26.7 (`tree-sitter build --wasm`). The package ships no tags query; the query `@getkibi/plugin-treesitter` uses is Kibi-authored and recorded in its `catalog.json`.
