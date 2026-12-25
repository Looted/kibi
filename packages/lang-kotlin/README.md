# @getkibi/lang-kotlin

The Kotlin grammar for [`@getkibi/plugin-treesitter`](https://www.npmjs.com/package/@getkibi/plugin-treesitter). It holds data only: the parser WebAssembly, its license and the grammar patch it is built with. It has no code and no install scripts.

```sh
npm install --save-dev @getkibi/plugin-treesitter @getkibi/lang-kotlin
```

`@getkibi/plugin-treesitter` finds this package next to itself, checks every grammar file's SHA-256 against the digest its own release pins, and refuses the file if the digest differs, so a grammar never runs unless it is the one that release was qualified with. Without this package, Kotlin files are refused with this install line instead of being skipped. `kibi doctor` names the packs a repository needs.

| File | Extensions | Bytes | SHA-256 |
| --- | --- | --- | --- |
| `tree-sitter-kotlin.wasm` | `.kt`, `.kts` | 3576591 | `c4ab91068e9c61ef13beb9dd5cb0c0598e7bee3a43cac86c5f473cbb5aadd328` |

The grammar is [`@tree-sitter-grammars/tree-sitter-kotlin`](https://registry.npmjs.org/@tree-sitter-grammars/tree-sitter-kotlin/-/tree-sitter-kotlin-1.1.0.tgz) 1.1.0, under the MIT license in `LICENSE`, with one patch. It was published from [77dd60ea0a90](https://github.com/tree-sitter-grammars/tree-sitter-kotlin/commit/77dd60ea0a9003ce062c9728a513ffe1aaff8c82). Release 1.1.0 refuses some valid Kotlin, so `tree-sitter-kotlin-1.1.0-valid-code.patch` (in this package) changes `grammar.js` and the external scanner:

- the last member of a class body needs no line break or `;` before `}`;
- `open` may be the name of a variable;
- a declaration with modifiers wins over an annotated expression, so `@Ann open class A`, `@Ann annotation class B` or `@Ann const val c` declare what they say, `@Suppress("x")` keeps its arguments instead of being read as an annotation before `("x")`, and a modifier may stand on a line of its own;
- a `{` after a `by` delegate opens the class body, as the Kotlin compiler reads it, and is not a lambda passed to the delegate;
- `context(logger: Logger)` before a declaration is read as context parameters; the older `context(Logger)` form cannot be told from a call and stays unread;
- `set = x` or `get = x` on its own line assigns a variable and is not an accessor of the property above it.

The query `@getkibi/plugin-treesitter` uses for Kotlin is recorded in its `catalog.json`: kibi-authored declaration query; upstream package ships no tags.scm.

## Rebuild the file

These steps, with `tree-sitter-cli` 0.26.7, give the bytes in the table (`PATCH` is the path of the patch file):

```sh
npm pack @tree-sitter-grammars/tree-sitter-kotlin@1.1.0
tar -xzf tree-sitter-grammars-tree-sitter-kotlin-1.1.0.tgz
cd package
patch -p1 < "$PATCH"
tree-sitter generate --abi 14
tree-sitter build --wasm -o tree-sitter-kotlin.wasm
```

Keep the output name: it is embedded in the file, so another name gives another SHA-256.
