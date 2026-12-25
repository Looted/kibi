# @getkibi/lang-zig

The Zig grammar for [`@getkibi/plugin-treesitter`](https://www.npmjs.com/package/@getkibi/plugin-treesitter). It holds data only: the parser WebAssembly, its license and the grammar patch it is built with. It has no code and no install scripts.

```sh
npm install --save-dev @getkibi/plugin-treesitter @getkibi/lang-zig
```

`@getkibi/plugin-treesitter` finds this package next to itself, checks every grammar file's SHA-256 against the digest its own release pins, and refuses the file if the digest differs, so a grammar never runs unless it is the one that release was qualified with. Without this package, Zig files are refused with this install line instead of being skipped. `kibi doctor` names the packs a repository needs.

| File | Extensions | Bytes | SHA-256 |
| --- | --- | --- | --- |
| `tree-sitter-zig.wasm` | `.zig` | 709705 | `9c12f4c7dc574cb136380c2ee258560c46d0919da3294232650f3b792f5abe8e` |

The grammar is [`@tree-sitter-grammars/tree-sitter-zig`](https://registry.npmjs.org/@tree-sitter-grammars/tree-sitter-zig/-/tree-sitter-zig-1.1.2.tgz) 1.1.2, under the MIT license in `LICENSE`. It was published from [b670c8df85a1](https://github.com/tree-sitter-grammars/tree-sitter-zig/commit/b670c8df85a1568f498aa5c8cae42f51a90473c0), with one patch. Release 1.1.2 refuses some valid Zig, so `tree-sitter-zig-1.1.2-valid-code.patch` (in this package) changes `grammar.js`:

- a `struct`, `enum`, `union` or `opaque` may be empty;
- an error set may be the type of a field;
- `async` and `await` are ordinary names, as they are since Zig 0.14;
- inline assembly clobbers may be a struct literal or a name;
- an `if` expression may be the element type of a pointer or slice.

The query `@getkibi/plugin-treesitter` uses for Zig is recorded in its `catalog.json`: kibi-authored declaration query; upstream package ships no tags.scm.

## Rebuild the file

These steps, with `tree-sitter-cli` 0.26.7, give the bytes in the table (`PATCH` is the path of the patch file):

```sh
npm pack @tree-sitter-grammars/tree-sitter-zig@1.1.2
tar -xzf *tree-sitter-zig-1.1.2.tgz
cd package
patch -p1 < "$PATCH"
tree-sitter generate --abi 14
tree-sitter build --wasm -o tree-sitter-zig.wasm
```

Keep the output name: it is embedded in the file, so another name gives another SHA-256.
