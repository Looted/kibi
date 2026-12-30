---
"@getkibi/plugin-treesitter": minor
"@getkibi/cli": minor
"@getkibi/lang-objc": minor
---

<!-- release: new -->

**Symbols for Objective-C.** `@getkibi/plugin-treesitter` now reads classes, categories, protocols, methods, properties, C functions, enums and typedefs in `.m` files and in `.h` headers that declare a class or protocol. Install the new `@getkibi/lang-objc` grammar pack next to the plugin. A macro Kibi cannot read is reported at its own lines. C and C++ headers are read as before, and Objective-C++ (`.mm`) is not read. <!-- test: packages/plugin-treesitter/tests/objc.test.ts::reads types, classes, categories, protocols, methods and properties --> <!-- test: packages/cli/tests/plugins/source-classification-cases.test.ts::read an Objective-C header from its classes, and leave C and C++ as they were --> <!-- test: packages/cli/tests/commands/check-staged-cfamily-macros.test.ts::blocks an Objective-C change only at the place of the macro -->
