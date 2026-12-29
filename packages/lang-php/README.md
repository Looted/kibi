# @getkibi/lang-php

The PHP grammar for [`@getkibi/plugin-treesitter`](https://www.npmjs.com/package/kibi-plugin-treesitter). It holds data only: the parser WebAssembly, its license and the grammar patch it is built with. It has no code and no install scripts.

```sh
npm install --save-dev @getkibi/plugin-treesitter @getkibi/lang-php
```

`@getkibi/plugin-treesitter` finds this package next to itself, checks every grammar file's SHA-256 against the digest its own release pins, and refuses the file if the digest differs, so a grammar never runs unless it is the one that release was qualified with. Without this package, PHP files are refused with this install line instead of being skipped. `kibi doctor` names the packs a repository needs.

| File | Extensions | Bytes | SHA-256 |
| --- | --- | --- | --- |
| `tree-sitter-php.wasm` | `.php` | 1065842 | `f113b2c1cd812d8bbb4cae8a71eef122bd58e249d3f9d44349ed9ce56889a3b0` |

The grammar is [`tree-sitter-php`](https://registry.npmjs.org/tree-sitter-php/-/tree-sitter-php-0.24.2.tgz) 0.24.2, built from [5b5627faaa29](https://github.com/tree-sitter/tree-sitter-php/commit/5b5627faaa290d89eb3d01b9bf47c3bb9e797dea), under the MIT license in `LICENSE`. It carries one patch. Release 0.24.2 refuses some valid code, so `tree-sitter-php-0.24.2-valid-code.patch` (in this package) changes `common/define-grammar.js`:

- a bare key inside a string may be a reserved word, as in `"$frame[class]"`.

Its tags queries stay in `@getkibi/plugin-treesitter`, which records their provenance in `catalog.json`.

## Rebuild the file

These steps, with `tree-sitter-cli` 0.26.7, give the bytes in the table (`PATCH` is the path of the patch file):

```sh
npm pack tree-sitter-php@0.24.2
tar -xzf tree-sitter-php-0.24.2.tgz
cd package
patch -p1 < "$PATCH"
cp php/src/tree_sitter/array.h ../array.h
cd php
tree-sitter generate --abi 15
cp ../../array.h src/tree_sitter/array.h
tree-sitter build --wasm -o ../tree-sitter-php.wasm .
```

The scanner is built with the header the release ships, not the one `generate` writes over it. Keep the output name: it is embedded in the file, so another name gives another SHA-256.
