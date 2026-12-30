---
"@getkibi/plugin-treesitter": patch
---
<!-- release: internal -->
**The package README says how a `.h` header gets its language.** The package reads a header only in the language it is given. The Kibi host reads one as C unless its code shows C++ or Objective-C.

<!-- test: packages/cli/tests/plugins/header-language.test.ts::is C unless its code shows C++ or Objective-C -->
