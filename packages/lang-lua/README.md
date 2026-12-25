# @getkibi/lang-lua

The Lua grammar for [`@getkibi/plugin-treesitter`](https://www.npmjs.com/package/@getkibi/plugin-treesitter). It holds data only: the parser WebAssembly and its license. It has no code and no install scripts.

```sh
npm install --save-dev @getkibi/plugin-treesitter @getkibi/lang-lua
```

`@getkibi/plugin-treesitter` finds this package next to itself, checks every grammar file's SHA-256 against the digest its own release pins, and refuses the file if the digest differs, so a grammar never runs unless it is the one that release was qualified with. Without this package, Lua files are refused with this install line instead of being skipped. `kibi doctor` names the packs a repository needs.

| File | Extensions | Bytes | SHA-256 |
| --- | --- | --- | --- |
| `tree-sitter-lua.wasm` | `.lua` | 49488 | `6d95607fc7d78964cfdf065ccb1ba76be5ed217c5ec0d0a3cace13c59fa1ae43` |

The grammar is [`@tree-sitter-grammars/tree-sitter-lua`](https://registry.npmjs.org/@tree-sitter-grammars/tree-sitter-lua/-/tree-sitter-lua-0.4.1.tgz) 0.4.1, under the MIT license in `LICENSE`. It was published from [816840c592ab](https://github.com/tree-sitter-grammars/tree-sitter-lua/commit/816840c592ab973500ae9750763c707b447e7fef), and this file is the WebAssembly shipped inside that tarball.

The query `@getkibi/plugin-treesitter` uses for Lua is recorded in its `catalog.json`: definitions of the package's queries/tags.scm, extended by Kibi; no references.
