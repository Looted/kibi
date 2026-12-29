# @getkibi/lang-prolog

The SWI-Prolog grammar for [`@getkibi/plugin-treesitter`](https://www.npmjs.com/package/kibi-plugin-treesitter). It holds data only: the parser WebAssembly, its license and the grammar patch it is built with. It has no code and no install scripts.

```sh
npm install --save-dev @getkibi/plugin-treesitter @getkibi/lang-prolog
```

`@getkibi/plugin-treesitter` finds this package next to itself, checks every grammar file's SHA-256 against the digest its own release pins, and refuses the file if the digest differs, so a grammar never runs unless it is the one that release was qualified with. Without this package, SWI-Prolog files are refused with this install line instead of being skipped. `kibi doctor` names the packs a repository needs.

| File | Extensions | Bytes | SHA-256 |
| --- | --- | --- | --- |
| `tree-sitter-swi_prolog.wasm` | `.plt` | 238204 | `e523dfd2bea5c87015138e9d05087efdaf20f539b96ab2b4b485b4d316debbce` |

The grammar is [`tree-sitter-swi-prolog`](https://registry.npmjs.org/tree-sitter-swi-prolog/-/tree-sitter-swi-prolog-0.1.3.tgz) 0.1.3, built from [1731abe28070](https://github.com/Looted/tree-sitter-swi-prolog/tree/1731abe280700caa64de897e790bdc15c0a00e40), under the MIT license in `LICENSE`. It carries one patch. Release 0.1.3 refuses some valid code, so `tree-sitter-swi-prolog-0.1.3-valid-code.patch` (in this package) changes `grammar.js`:

- as an argument, `a|b` is read, as SWI-Prolog reads it;
- a symbol atom before a variable is read as a prefix operator, as in `~A` after `op(300, fy, ~)`.

Its tags queries stay in `@getkibi/plugin-treesitter`, which records their provenance in `catalog.json`.

## Rebuild the file

These steps, with `tree-sitter-cli` 0.26.7, give the bytes in the table (`PATCH` is the path of the patch file):

```sh
npm pack tree-sitter-swi-prolog@0.1.3
tar -xzf tree-sitter-swi-prolog-0.1.3.tgz
cd package
patch -p1 < "$PATCH"
tree-sitter generate --abi 15
tree-sitter build --wasm -o tree-sitter-swi_prolog.wasm
```

Keep the output name: it is embedded in the file, so another name gives another SHA-256.
