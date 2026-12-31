---
"@getkibi/plugin-treesitter": minor
"@getkibi/cli": minor
"@getkibi/lang-objcpp": minor
---

<!-- release: new -->

**Symbols for Objective-C++.** `@getkibi/plugin-treesitter` now reads `.mm` files, and `.h` headers that hold both C++ and Objective-C, listing what each language declares. Install the new `@getkibi/lang-objcpp` grammar pack next to the plugin. A macro Kibi cannot read is reported at its own lines. A macro with a body is listed as in `.cpp` files, such as `TEST(Suite, Name) {}`, except inside `@implementation`, where one with nothing before its name is reported as in `.m` files. Plain C++ and plain Objective-C are read as before. <!-- test: packages/plugin-treesitter/tests/objc.test.ts::reads what C++ declares beside what Objective-C declares --> <!-- test: packages/plugin-treesitter/tests/objc.test.ts::reads a header said to be Objective-C++ with both --> <!-- test: packages/cli/tests/plugins/source-classification-cases.test.ts::read a header that holds both C++ and Objective-C as Objective-C++ --> <!-- test: packages/plugin-treesitter/tests/objc.test.ts::lists a macro with a body as C++ does --> <!-- test: packages/plugin-treesitter/tests/objc.test.ts::reports a macro with a body over all of its lines -->
