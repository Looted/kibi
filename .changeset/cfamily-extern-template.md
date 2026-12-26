---
"@getkibi/plugin-treesitter": patch
"@getkibi/cli": patch
---

<!-- release: fix -->

**An `extern template` instantiation no longer leaves a C++ file partly read.** A class or function instantiation that names no operator and is one whole statement, starting its line outside any directive, declares nothing and is read as blank; one Kibi cannot tell is whole, one over 2,000 characters, a variable instantiation or a member class such as `struct A<int>::B` is left as before. <!-- test: packages/plugin-treesitter/tests/cfamily-declarations.test.ts::reads past an extern template, which declares nothing --> <!-- test: packages/plugin-treesitter/tests/preprocessor-blanking.test.ts::leaves a statement that might run into the next one --> What followed such a statement could lose its namespace; it now has it, so a record titled for `operator|(E,E)` in such a file takes `ns.operator|(E,E)`, and the check names the locators it finds. An enum or type that gains its namespace this way is asked for a new type-shape record, without naming the old one. Blanking never writes over a comment, so a comment that ends on a blanked line no longer hides what follows. <!-- test: packages/plugin-treesitter/tests/preprocessor-idioms.test.ts::blanks around a comment that crosses what is blanked -->
