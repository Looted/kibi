# @getkibi/lang-powershell

The PowerShell grammar for [`@getkibi/plugin-treesitter`](https://www.npmjs.com/package/@getkibi/plugin-treesitter). It holds data only: the parser WebAssembly, its license and the grammar patch it is built with. It has no code and no install scripts.

```sh
npm install --save-dev @getkibi/plugin-treesitter @getkibi/lang-powershell
```

`@getkibi/plugin-treesitter` finds this package next to itself, checks every grammar file's SHA-256 against the digest its own release pins, and refuses the file if the digest differs, so a grammar never runs unless it is the one that release was qualified with. Without this package, PowerShell files are refused with this install line instead of being skipped. `kibi doctor` names the packs a repository needs.

| File | Extensions | Bytes | SHA-256 |
| --- | --- | --- | --- |
| `tree-sitter-powershell.wasm` | `.ps1`, `.psm1` | 1118946 | `f12e94354b3dd33e8555adc33b77b9fe239a351734e2754efae1c453a163d285` |

The grammar is [`tree-sitter-powershell`](https://registry.npmjs.org/tree-sitter-powershell/-/tree-sitter-powershell-0.26.6.tgz) 0.26.6, under the MIT license in `LICENSE`. It was published from [65ea6919e816](https://github.com/airbus-cert/tree-sitter-powershell/commit/65ea6919e816a7ac142acec7ee72757f89db8439), with one patch. Release 0.26.6 refuses some valid PowerShell, so `tree-sitter-powershell-0.26.6-valid-code.patch` (in this package) changes `grammar.js` and `src/scanner.c`:

- a variable may have a path or wildcard written right after it;
- `break` and `continue` may name a label without its colon;
- an `enum` may carry attributes;
- a script block may be empty, and may follow a member name without parentheses;
- `-band`, `-bor` and `-bxor` join expressions in the places `-and` and `-or` do;
- a script's own `dynamicparam`, `begin`, `process`, `end` and `clean` blocks are named blocks, not commands, when a `{` follows the word;
- the body of a function may follow `param(...)` on the same line;
- a command may start with `begin-`, `process-`, `end-` and the like inside a function;
- a class or an enum may name a base type with its namespace and type arguments, and a constructor may call `base(...)`;
- `configuration Name {` declares a named command;
- an empty or comment-only file is a script.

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
