# @getkibi/lang-bash

The Bash grammar for [`@getkibi/plugin-treesitter`](https://www.npmjs.com/package/kibi-plugin-treesitter). It holds data only: the parser WebAssembly, its license and the grammar patch it is built with. It has no code and no install scripts.

```sh
npm install --save-dev @getkibi/plugin-treesitter @getkibi/lang-bash
```

`@getkibi/plugin-treesitter` finds this package next to itself, checks every grammar file's SHA-256 against the digest its own release pins, and refuses the file if the digest differs, so a grammar never runs unless it is the one that release was qualified with. Without this package, Bash files are refused with this install line instead of being skipped. `kibi doctor` names the packs a repository needs.

| File | Extensions | Bytes | SHA-256 |
| --- | --- | --- | --- |
| `tree-sitter-bash.wasm` | `.bash`, `.sh` | 1414203 | `e43c967d52ec365fc72e68a6cea6967ac3410844270a7b6363fc82bc0b56414c` |

The grammar is [`tree-sitter-bash`](https://registry.npmjs.org/tree-sitter-bash/-/tree-sitter-bash-0.25.1.tgz) 0.25.1, built from [801326684a26](https://github.com/tree-sitter/tree-sitter-bash/commit/801326684a26ffc4e749bb016c50c6c30bdfa345), under the MIT license in `LICENSE`. It carries one patch. Release 0.25.1 refuses some valid code, so `tree-sitter-bash-0.25.1-valid-code.patch` (in this package) changes `grammar.js` and `src/scanner.c`:

- the base of a number may be a plain expansion, as in `10#$x`;
- the offset and length of `${s:$a:$b}` may be plain expansions;
- in `[[ ]]`, `&&` or `||` may follow a test made with `=`;
- a regex after `=~` may start with a quoted part and go on, as in `"$dir"/(.*)$`, where the quoted part holds only text, `$name` or `${name}` and the rest holds no quote or substitution.

Its tags queries stay in `@getkibi/plugin-treesitter`, which records their provenance in `catalog.json`.

## Rebuild the file

These steps, with `tree-sitter-cli` 0.26.7, give the bytes in the table (`PATCH` is the path of the patch file):

```sh
npm pack tree-sitter-bash@0.25.1
tar -xzf tree-sitter-bash-0.25.1.tgz
cd package
patch -p1 < "$PATCH"
cp src/tree_sitter/array.h ../array.h
tree-sitter generate --abi 15
cp ../array.h src/tree_sitter/array.h
tree-sitter build --wasm -o tree-sitter-bash.wasm
```

The scanner is built with the header the release ships, not the one `generate` writes over it. Keep the output name: it is embedded in the file, so another name gives another SHA-256.
