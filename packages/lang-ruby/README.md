# @getkibi/lang-ruby

The Ruby grammar for [`@getkibi/plugin-treesitter`](https://www.npmjs.com/package/kibi-plugin-treesitter). It holds data only: the parser WebAssembly, its license and the grammar patch it is built with. It has no code and no install scripts.

```sh
npm install --save-dev @getkibi/plugin-treesitter @getkibi/lang-ruby
```

`@getkibi/plugin-treesitter` finds this package next to itself, checks every grammar file's SHA-256 against the digest its own release pins, and refuses the file if the digest differs, so a grammar never runs unless it is the one that release was qualified with. Without this package, Ruby files are refused with this install line instead of being skipped. `kibi doctor` names the packs a repository needs.

| File | Extensions | Bytes | SHA-256 |
| --- | --- | --- | --- |
| `tree-sitter-ruby.wasm` | `.rb` | 2126306 | `6b718f6be9a0653242efc88af43e67c5901befad074bca6078ba3505c2b3b1ff` |

The grammar is [`tree-sitter-ruby`](https://registry.npmjs.org/tree-sitter-ruby/-/tree-sitter-ruby-0.23.1.tgz) 0.23.1, built from [71bd32fb7607](https://github.com/tree-sitter/tree-sitter-ruby/commit/71bd32fb7607035768799732addba884a37a6210), under the MIT license in `LICENSE`. It carries one patch. Release 0.23.1 refuses some valid code, so `tree-sitter-ruby-0.23.1-valid-code.patch` (in this package) changes `src/scanner.c`:

- a symbol may hold any character past ASCII, as in `:☠`.

Its tags queries stay in `@getkibi/plugin-treesitter`, which records their provenance in `catalog.json`.

## Rebuild the file

These steps, with `tree-sitter-cli` 0.26.7, give the bytes in the table (`PATCH` is the path of the patch file):

```sh
npm pack tree-sitter-ruby@0.23.1
tar -xzf tree-sitter-ruby-0.23.1.tgz
cd package
patch -p1 < "$PATCH"
cp src/tree_sitter/array.h ../array.h
tree-sitter generate --abi 14
cp ../array.h src/tree_sitter/array.h
tree-sitter build --wasm -o tree-sitter-ruby.wasm
```

The scanner is built with the header the release ships, not the one `generate` writes over it. Keep the output name: it is embedded in the file, so another name gives another SHA-256.
