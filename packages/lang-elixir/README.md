# @getkibi/lang-elixir

The Elixir grammar for [`@getkibi/plugin-treesitter`](https://www.npmjs.com/package/@getkibi/plugin-treesitter). It holds data only: the parser WebAssembly and its license. It has no code and no install scripts.

```sh
npm install --save-dev @getkibi/plugin-treesitter @getkibi/lang-elixir
```

`@getkibi/plugin-treesitter` finds this package next to itself, checks every grammar file's SHA-256 against the digest its own release pins, and refuses the file if the digest differs, so a grammar never runs unless it is the one that release was qualified with. Without this package, Elixir files are refused with this install line instead of being skipped. `kibi doctor` names the packs a repository needs.

| File | Extensions | Bytes | SHA-256 |
| --- | --- | --- | --- |
| `tree-sitter-elixir.wasm` | `.ex`, `.exs` | 1412267 | `ed99093c548c12d43f7e337fd3440e9e2daa2ec671a5e29aadb6c6dcb2232a62` |

The grammar is [`tree-sitter-elixir`](https://registry.npmjs.org/tree-sitter-elixir/-/tree-sitter-elixir-0.3.5.tgz) 0.3.5, under the Apache License 2.0 in `LICENSE`. It was published from [e2d9e6e0e76b](https://github.com/elixir-lang/tree-sitter-elixir/commit/e2d9e6e0e76b0c436fa48a0b8c32a031d0cbdf49), and this file is the WebAssembly shipped inside that tarball.

The query `@getkibi/plugin-treesitter` uses for Elixir is recorded in its `catalog.json`: kibi-authored module query; the analyzer reads definitions from the whole tree.
