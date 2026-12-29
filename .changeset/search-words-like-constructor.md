---
"@getkibi/agent-core": patch
"@getkibi/cli": patch
"@getkibi/plugin-treesitter": patch
"@getkibi/plugin-local-semantic": patch
"@getkibi/plugin-onboarding": patch
"kibi-claude": patch
"@getkibi/codex": patch
"@getkibi/cursor": patch
"kibi-vibe": patch
"kibi-zcode": patch
"kibi-antigravity": patch
---

<!-- release: fix -->

**Kibi failed in a project where a requirement or a file used a word such as `constructor`.** With the word in a requirement or a decision, `kibi search` and `kb_search` answered `list.push is not a function` for every question. With a source file of that name linked in `.kb/symbols.yaml`, `kb_query`, and `kibi check` or `kb_check` where they read the symbol index, stopped with `bucket.push is not a function`. Both cases now answer. <!-- test: packages/cli/tests/inherited-words.test.ts::search answers in a project whose requirements use them -->

### Technical summary

- Names and words that every JavaScript object answers to (`constructor`, `toString` and the like) are now read only where the project's own files hold them. A source file of such a name no longer breaks the index the hooks read. <!-- test: packages/agent-core/tests/inherited-words.test.ts::each keeps its own symbols, and no other path has any -->
- A fact whose property is named `constructor` no longer quotes JavaScript source in its sentence. A rule that counts `one constructor` is no longer read as a duration, and a value fact with that unit is compared as a number again. <!-- test: packages/cli/tests/inherited-words.test.ts::a rule's state named constructor is compared as a word -->
- The semantic and onboarding analyzers read `30 constructor` as thirty of something, as they read `30 orders`, not as a number with no value. <!-- test: packages/plugin-onboarding/tests/inherited-words.test.ts::reads each such word as a unit of its own count -->
- A proof contract may name a type or a predicate `constructor`: its rule certificate is built and re-checked like any other. <!-- test: packages/cli/tests/inherited-words.test.ts::Kibi reads such types and predicates from the code -->
- A predicate schema with an argument of such a name plans a predicate without failing. <!-- test: packages/cli/tests/inherited-words.test.ts::has no constants for it unless the schema declares them -->
- An Elixir module attribute such as `@constructor` is no longer listed as a declaration. <!-- test: packages/plugin-treesitter/tests/declaration-languages.test.ts::declares nothing -->
- An import of a module named `constructor` follows the `tsconfig.json` path pattern again in the staged check. <!-- test: packages/cli/tests/inherited-words.test.ts::an import of a module named constructor follows the path pattern -->
