# @getkibi/lang-objcpp

The Objective-C++ grammar for [`@getkibi/plugin-treesitter`](https://www.npmjs.com/package/@getkibi/plugin-treesitter). It holds data only: the parser WebAssembly, the grammar source and pinned tool versions it is built from, and the licenses. It has no scripts, and nothing in it runs when the plugin reads a file.

```sh
npm install --save-dev @getkibi/plugin-treesitter @getkibi/lang-objcpp
```

`@getkibi/plugin-treesitter` finds this package next to itself, checks every grammar file's SHA-256 against the digest its own release pins, and refuses the file if the digest differs. Without this package, Objective-C++ files are refused with this install line instead of being skipped. `kibi doctor` names the packs a repository needs.

| File | Extensions | Bytes | SHA-256 |
| --- | --- | --- | --- |
| `tree-sitter-objcpp.wasm` | `.mm`, and `.h` headers that hold both C++ and Objective-C | 4780228 | `fb52e967db57d15755bd09707a17fad6d079d98f59b882a6bdbb0943784187c1` |

## The grammar

No published grammar reads Objective-C++, so this one is built from two that are published: [`tree-sitter-cpp`](https://registry.npmjs.org/tree-sitter-cpp/-/tree-sitter-cpp-0.23.4.tgz) 0.23.4 and [`tree-sitter-objc`](https://registry.npmjs.org/tree-sitter-objc/-/tree-sitter-objc-3.0.2.tgz) 3.0.2, both under the MIT license in `LICENSE`. `grammar/grammar.js` adds the rules of the second to the first, and `grammar/extra.json` holds the conflicts that joining them brings. Plain C++ and plain Objective-C are read by their own grammars.

## How the file is built

The build scripts are kept in [Kibi's repository](https://github.com/Looted/kibi/tree/master/packages/lang-objcpp/grammar) and are not published in this package. `grammar/build.mjs` there does every step, in a temporary folder:

1. installs `tree-sitter-cpp` 0.23.4, `tree-sitter-objc` 3.0.2, `tree-sitter-c` 0.23.4 and `web-tree-sitter` 0.27.0 with `npm ci --ignore-scripts`, from the digests in `grammar/package-lock.json`;
2. runs `tree-sitter generate --abi 14 grammar.js` with `tree-sitter-cli` 0.26.7, and takes the scanner of `tree-sitter-cpp`, renamed from `tree_sitter_cpp_` to `tree_sitter_objcpp_`;
3. builds the file with the parse tables as generated;
4. re-encodes the dense rows of those tables with `grammar/compact-tables.mjs` and builds again. Kept dense, the tables make the file 14.5 MB; re-encoded, it is 4.7 MB;
5. parses the repository's `grammar/samples/`, and any files named, with both builds, and fails unless every tree is the same;
6. fails unless the second build is, byte for byte, the file in this pack.

```sh
node grammar/build.mjs [more .mm files to compare]
node grammar/build.mjs --write   # after a change to the grammar
```

The output file name is embedded in the file. The declaration queries `@getkibi/plugin-treesitter` uses are recorded in its `catalog.json`.
