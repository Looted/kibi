---
"@getkibi/plugin-treesitter": patch
"@getkibi/cli": patch
---

<!-- release: fix -->

**C and C++ files wrapped in a pair of macros, such as `LIB_NAMESPACE_BEGIN` and `LIB_NAMESPACE_END`, are now read.** Two macros whose names differ in one word (`begin`/`end`, `start`/`end` or `stop`, `open`/`close`, `push`/`pop`, `enter`/`leave`), each alone on one line, are a pair. The names between them are listed under the namespaces the file's own `#define`s give the pair, where those definitions are in force: before the macro, not undone and not left to a condition. Where the file does not say, each of the two lines is reported (`TREESITTER_MACRO_UNREAD`) and the names between are listed without what the macro adds, so they may lack a namespace or `extern "C"` linkage. `kibi check --staged` blocks a change to one of those two lines until an impact review is authored, and leaves a change between them to be judged as in any file. <!-- test: packages/cli/tests/commands/check-staged-cfamily-macros.test.ts::judges a pair of macros by its own two lines -->

### Technical summary

- A pair the file defines as namespaces, linkage blocks or nothing is read without a finding. <!-- test: packages/plugin-treesitter/tests/macro-reading.test.ts::are written as the namespaces the file defines them to be -->
- A pair the file defines with other braces, or as blocks that do not balance, is left as written; any other definition is reported as one the file does not explain. <!-- test: packages/plugin-treesitter/tests/macro-reading.test.ts::stay as written where the definitions give something else -->
- A pair is left as written when reading it apart would lose or rename a declaration outside its two lines that was read without error. <!-- test: packages/plugin-treesitter/tests/macro-reading.test.ts::stay as written where reading them apart would lose a declaration -->
- Reading a large C++ file walks the syntax tree less.
