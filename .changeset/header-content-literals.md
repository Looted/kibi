---
"@getkibi/cli": patch
---
<!-- release: fix -->
**A C header is no longer read as C++ for text that is not code.** Kibi read a `.h` header as C++ when a C++ word sat in a string after a `'"'` character, in a comment that runs past the first 64 KiB, or when the header used a `[[gnu::unused]]` style attribute, which C23 also has. Such headers are now read as C.

<!-- test: packages/cli/tests/plugins/header-language.test.ts::takes no sign from a literal, a comment or an attribute -->
