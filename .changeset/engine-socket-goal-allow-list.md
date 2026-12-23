---
"@getkibi/cli": patch
"@getkibi/core": patch
---

<!-- release: behaviour -->

**The engine socket runs only goals on an allow list.** A client that sends its own Prolog to the `query` method may now be refused; the Kibi CLI, MCP server and agent plugins need no change. <!-- test: packages/cli/tests/consumer/phase1-storage-sandbox-and-rebase.test.ts::the branch engine socket refuses goals outside its allow list, however they are wrapped -->

- The daemon parses each goal and walks it, meta-predicate arguments and closures included, and refuses every predicate that is not listed, variable goals, and `use_module` of anything but a few libraries and Kibi's own modules, so wrapping a shell, database, file stream or temporary file predicate in `ignore`, `forall`, `maplist` or `foldl` is refused too. <!-- test: packages/cli/tests/consumer/phase1-storage-sandbox-and-rebase.test.ts::the branch engine socket refuses goals outside its allow list, however they are wrapped -->
- A goal can no longer run a command through message formatting: `throw` takes only an atom or a known error class, `message_to_string` is not allowed, and the daemon writes any other thrown term as data instead of translating it. <!-- test: packages/cli/tests/consumer/phase1-storage-sandbox-and-rebase.test.ts::the branch engine socket refuses goals outside its allow list, however they are wrapped -->
- Every branch of a goal is checked, and nothing is trusted to be bound later. Kibi's own clients load a core module with `kb:kb_use_core_module/1`, which takes the file name of a client module and loads the copy beside the engine's `kb.pl`. <!-- test: packages/cli/tests/consumer/phase1-storage-sandbox-and-rebase.test.ts::the branch engine socket refuses goals outside its allow list, however they are wrapped -->
- Attaching, detaching and migrating a store are refused: they consult the `.pl` files of the directory named, which runs their directives. <!-- test: packages/cli/tests/consumer/phase1-storage-sandbox-and-rebase.test.ts::the branch engine socket refuses goals outside its allow list, however they are wrapped --> The daemon still attaches the store it serves.
- A goal is one term: text after it is refused instead of being silently left out. <!-- test: packages/cli/tests/consumer/phase1-storage-sandbox-and-rebase.test.ts::the branch engine socket refuses goals outside its allow list, however they are wrapped -->
- Large goals run again up to the socket's request limit, and a goal too large for Prolog's stack is reported as out of resources, not as refused. <!-- test: packages/cli/tests/consumer/phase1-storage-sandbox-and-rebase.test.ts::the branch engine socket refuses goals outside its allow list, however they are wrapped --> `kibi check --certificates` and `--write-certificates` hand the engine the bundle as data instead of as goal text.
- Allowed Kibi predicates still write, and export to a path the client names; the socket's per-user directory remains the access boundary.
