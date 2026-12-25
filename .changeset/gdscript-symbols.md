---
"@getkibi/plugin-treesitter": minor
"@getkibi/cli": minor
---

<!-- release: new -->

**GDScript symbols.** `@getkibi/plugin-treesitter` now reads symbols in Godot `.gd` files. Install the new `@getkibi/lang-gdscript` grammar pack next to the plugin; `kibi doctor` and `kibi init` name it for a project that tracks `.gd` files. <!-- test: packages/cli/tests/plugins/language-pack-suggestion.test.ts::suggests the plugin for symbols alone in a language it cannot prove -->

Technical summary: the new data-only pack carries `tree-sitter-gdscript` 6.1.0, patched so that names may use any Unicode letter and any statement may follow `;`, as in Godot 4, and the plugin adds a Kibi-authored query. <!-- test: packages/cli/tests/commands/check-staged-gdscript.test.ts::reads a script whose names use other letters and that has a statement after `;` --> It returns a `class` for `class_name` and inner classes, a `function` or `method`, a `property` for a `signal`, an `enum`, and a `variable` for a `const` of the script or of a class. <!-- test: packages/plugin-treesitter/tests/broad-catalog.test.ts::reads GDScript classes, functions, signals, enums and constants --> A script that calls `add_user_signal()` on itself is reported as partly analyzed with `TREESITTER_GDSCRIPT_DYNAMIC_SIGNALS_UNAVAILABLE`. <!-- test: packages/plugin-treesitter/tests/broad-catalog.test.ts::reports GDScript signals added at run time to the script itself --> Source proofs do not read GDScript.
