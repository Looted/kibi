# @getkibi/lang-objc

The Objective-C grammar for [`@getkibi/plugin-treesitter`](https://www.npmjs.com/package/@getkibi/plugin-treesitter). It holds data only: the parser WebAssembly and its license. It has no code and no install scripts.

```sh
npm install --save-dev @getkibi/plugin-treesitter @getkibi/lang-objc
```

`@getkibi/plugin-treesitter` finds this package next to itself, checks every grammar file's SHA-256 against the digest its own release pins, and refuses the file if the digest differs, so a grammar never runs unless it is the one that release was qualified with. Without this package, Objective-C files are refused with this install line instead of being skipped. `kibi doctor` names the packs a repository needs.

| File | Extensions | Bytes | SHA-256 |
| --- | --- | --- | --- |
| `tree-sitter-objc.wasm` | `.m`, and `.h` headers that declare a class or protocol | 5317155 | `155bf61fc94941fa9d07c86cd46895f14dfb2549fb7f646faeb83765af05c970` |

The grammar is [`tree-sitter-objc`](https://registry.npmjs.org/tree-sitter-objc/-/tree-sitter-objc-3.0.2.tgz) 3.0.2, built from [18802acf31d0](https://github.com/tree-sitter-grammars/tree-sitter-objc/commit/18802acf31d0b5c1c1d50bdbc9eb0e1636cab9ed), under the MIT license in `LICENSE`. The file is the one inside the npm tarball. The declaration query `@getkibi/plugin-treesitter` uses is recorded in its `catalog.json`.

Objective-C++ (`.mm`) needs a grammar of its own, `@getkibi/lang-objcpp`.
