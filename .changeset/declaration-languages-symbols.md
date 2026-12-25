---
"@getkibi/plugin-treesitter": minor
"@getkibi/cli": minor
---

<!-- release: new -->

**Symbols for Dart and Scala.** `@getkibi/plugin-treesitter` now reads symbols in `.dart`, `.scala` and `.sc` files. Install the language's new `@getkibi/lang-*` grammar pack next to the plugin; `kibi doctor` and `kibi init` name it for a project that tracks such files. <!-- test: packages/cli/tests/plugins/language-pack-suggestion.test.ts::suggests the plugin for symbols alone in a language it cannot prove -->

Technical summary: each new pack is data only and the plugin holds the queries. Nothing local to a function body is a symbol. <!-- test: packages/plugin-treesitter/tests/declaration-languages.test.ts::reports no declaration local to a function body --> Scala overloads keep distinct locators through their parameter types. <!-- test: packages/plugin-treesitter/tests/declaration-languages.test.ts::reads Scala definitions, companions, givens and extension methods --> Generated Dart files, which open with `GENERATED CODE - DO NOT MODIFY`, now count as generated. <!-- test: packages/cli/tests/plugins/generated-sources-mutation.test.ts::reads the markers in the first five lines and first kilobyte only --> The Dart and Scala grammars are built from their crates.io crates. <!-- test: scripts/tests/grammar-provenance.test.ts::pins every grammar to an npm tarball or to a crate, never both --> Members of unnamed Scala `given`s and Dart extensions are told apart by the type, <!-- test: packages/plugin-treesitter/tests/declaration-languages.test.ts::keeps the members of unnamed Scala givens apart by the type each provides --> and a Scala object stays apart from the opaque type it accompanies. <!-- test: packages/plugin-treesitter/tests/declaration-languages.test.ts::tells a Scala companion object from the opaque type it accompanies --> Source proofs do not read either language.
