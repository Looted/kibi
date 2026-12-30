---
"@getkibi/plugin-treesitter": patch
"@getkibi/cli": patch
---

<!-- release: fix -->

**C and C++ names around macros and conversion functions.** A conversion function defined outside its class after `inline`, `constexpr`, `static`, `explicit` or a like specifier, as in `inline S::operator bool()`, is listed as `S.operator bool()` instead of `bool()` where the file reads that way without losing another conversion; after `[[...]]`, `__attribute__` or a macro it reads as before. `class Foo FINAL {` lists `Foo` with its members where a base clause, an access label, a member function or a statement settles that it is a class; `class Foo FINAL {}`, which nothing settles, is now reported where it was not. A function under a macro on its own line, such as `LIB_API`, is listed where it was missing before, unless reading past the macro would lose a name or otherwise make the reading of the file worse, and then it reads as before. <!-- test: packages/plugin-treesitter/tests/macro-reading.test.ts::has its own name, and the lines of the specifiers --> <!-- test: packages/plugin-treesitter/tests/macro-reading.test.ts::is read past where the body or a base clause settles it --> <!-- test: packages/plugin-treesitter/tests/macro-reading.test.ts::is read past, and its line is a place --> <!-- test: packages/plugin-treesitter/tests/macro-reading.test.ts::list the same names -->
