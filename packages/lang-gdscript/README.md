# @getkibi/lang-gdscript

The GDScript grammar for [`@getkibi/plugin-treesitter`](https://www.npmjs.com/package/@getkibi/plugin-treesitter). It holds data only: the parser WebAssembly, its license and the grammar patch it is built with. It has no code and no install scripts.

```sh
npm install --save-dev @getkibi/plugin-treesitter @getkibi/lang-gdscript
```

`@getkibi/plugin-treesitter` finds this package next to itself, checks every grammar file's SHA-256 against the digest its own release pins, and refuses the file if the digest differs, so a grammar never runs unless it is the one that release was qualified with. Without this package, GDScript files are refused with this install line instead of being skipped. `kibi doctor` names the packs a repository needs.

| File | Extensions | Bytes | SHA-256 |
| --- | --- | --- | --- |
| `tree-sitter-gdscript.wasm` | `.gd` | 472571 | `23adec42b8039b2605336f458dcb8ad5b6598c69a626a86cb2193d764a17e1b7` |

The grammar is [`tree-sitter-gdscript`](https://registry.npmjs.org/tree-sitter-gdscript/-/tree-sitter-gdscript-6.1.0.tgz) 6.1.0, built from [d2a0ee914d29](https://github.com/PrestonKnopp/tree-sitter-gdscript/commit/d2a0ee914d297b873a40dd4596bd1f7157ebc52b), under the MIT license in `LICENSE`, with one patch. Release 6.1.0 refuses some things Godot 4 accepts, so `tree-sitter-gdscript-6.1.0-godot4.patch` (in this package) changes `grammar.js` and `src/scanner.c`:

- an identifier may use any Unicode letter (`_` or `XID_Start`, then `XID_Continue`), not only ASCII;
- after `;` any statement may follow, an `if`, `for`, `while`, `match`, `func`, `class` or `enum` included, and in a class body any class member; an `enum` may also end with `;`;
- a comment at the start of a line stands in the block of the line after it, so it may stand before an indented `else`, `elif`, `continue` or `match` arm (runs of up to 100 such lines; a longer run ends the block, as upstream);
- `onready` is a keyword only before `var`, and a name elsewhere.

The package ships no tags query; the query `@getkibi/plugin-treesitter` uses is Kibi-authored and recorded in its `catalog.json`.

## Rebuild the file

The npm tarball ships no WebAssembly. These steps, with `tree-sitter-cli` 0.26.7, give the bytes in the table (`PATCH` is the path of the patch file):

```sh
npm pack tree-sitter-gdscript@6.1.0
tar -xzf tree-sitter-gdscript-6.1.0.tgz
cd package
patch -p1 < "$PATCH"
tree-sitter generate --abi 14
tree-sitter build --wasm -o tree-sitter-gdscript.wasm
```

Keep the output name: it is embedded in the file, so another name gives another SHA-256.
