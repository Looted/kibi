# @getkibi/lang-powershell

The PowerShell grammar for [`@getkibi/plugin-treesitter`](https://www.npmjs.com/package/@getkibi/plugin-treesitter). It holds data only: the parser WebAssembly, its license and the grammar patch it is built with. It has no code and no install scripts.

```sh
npm install --save-dev @getkibi/plugin-treesitter @getkibi/lang-powershell
```

`@getkibi/plugin-treesitter` finds this package next to itself, checks every grammar file's SHA-256 against the digest its own release pins, and refuses the file if the digest differs, so a grammar never runs unless it is the one that release was qualified with. Without this package, PowerShell files are refused with this install line instead of being skipped. `kibi doctor` names the packs a repository needs.

| File | Extensions | Bytes | SHA-256 |
| --- | --- | --- | --- |
| `tree-sitter-powershell.wasm` | `.ps1`, `.psm1` | 1154707 | `7de700a595e5a73bfe2bd3e8e2853d91c5740404f560582dadf5f121b184de78` |

The grammar is [`tree-sitter-powershell`](https://registry.npmjs.org/tree-sitter-powershell/-/tree-sitter-powershell-0.26.6.tgz) 0.26.6, under the MIT license in `LICENSE`. It was published from [65ea6919e816](https://github.com/airbus-cert/tree-sitter-powershell/commit/65ea6919e816a7ac142acec7ee72757f89db8439), with one patch. Release 0.26.6 refuses some valid PowerShell, so `tree-sitter-powershell-0.26.6-valid-code.patch` (in this package) changes `grammar.js`:

- a variable may have a path or wildcard written right after it;
- `break` and `continue` may name a label without its colon;
- an `enum` may carry attributes;
- a script block may be empty, and may follow a member name without parentheses;
- `-band`, `-bor` and `-bxor` join expressions in the places `-and` and `-or` do.

The query `@getkibi/plugin-treesitter` uses for PowerShell is recorded in its `catalog.json`: kibi-authored declaration query; upstream package ships no tags.scm.

## Rebuild the file

These steps, with `tree-sitter-cli` 0.26.7, give the bytes in the table (`PATCH` is the path of the patch file):

```sh
npm pack tree-sitter-powershell@0.26.6
tar -xzf *tree-sitter-powershell-0.26.6.tgz
cd package
patch -p1 < "$PATCH"
tree-sitter generate --abi 15
tree-sitter build --wasm -o tree-sitter-powershell.wasm
```

Keep the output name: it is embedded in the file, so another name gives another SHA-256.
