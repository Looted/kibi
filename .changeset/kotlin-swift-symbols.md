---
"@getkibi/plugin-treesitter": minor
"@getkibi/cli": minor
---

<!-- release: new -->

**Symbols for Kotlin and Swift.** `@getkibi/plugin-treesitter` now reads symbols in `.kt`, `.kts` and `.swift` files. Install the language's new `@getkibi/lang-*` grammar pack next to the plugin; `kibi doctor` and `kibi init` name it for a project that tracks such files. <!-- test: packages/cli/tests/plugins/language-pack-suggestion.test.ts::names the Kotlin and Swift packs for a project that tracks such files -->

Technical summary: each new pack is data only and the plugin holds the queries. Nothing local to a function body or another expression is a symbol. <!-- test: packages/plugin-treesitter/tests/declaration-languages.test.ts::declares nothing local to a Kotlin expression --> <!-- test: packages/plugin-treesitter/tests/declaration-languages.test.ts::declares nothing local to a Swift statement or closure --> Members of differently constrained Swift extensions stay apart by the `where` clause, <!-- test: packages/plugin-treesitter/tests/declaration-languages.test.ts::keeps the members of differently constrained extensions apart --> and members of Kotlin enum entries by their entry. <!-- test: packages/plugin-treesitter/tests/declaration-languages.test.ts::keeps the members of each enum entry apart --> A Kotlin file with context receivers and a Swift file with `#if` are reported as partly read. <!-- test: packages/plugin-treesitter/tests/declaration-languages.test.ts::reports a file with context receivers as partly read, and names nothing wrongly --> <!-- test: packages/plugin-treesitter/tests/declaration-languages.test.ts::reports conditional compilation as not evaluated --> Both grammars carry a patch, so they read more valid code than their upstream releases. <!-- test: scripts/tests/grammar-provenance.test.ts::ships and names the patch that lets Kotlin and Swift read valid code --> Source proofs read neither language.
