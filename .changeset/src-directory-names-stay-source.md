---
"@getkibi/agent-core": patch
"@getkibi/codex": patch
"@getkibi/cursor": patch
"@getkibi/opencode": patch
"kibi-antigravity": patch
"kibi-claude": patch
"kibi-vibe": patch
"kibi-zcode": patch
---

<!-- release: fix -->

**Production code in a `specs`, `test` or `fixtures` directory below `src` gets source guidance again.** The agent hooks took such a directory name to mean test code, so an edit there did not bring up the requirements linked to the file. <!-- test: packages/codex/tests/source-directory-names.test.ts::an edit of production code in a src directory named like a test directory gets source guidance -->

Test file names, `__tests__` and `__mocks__` directories, `src/test/java` (also `kotlin`, `scala`, `groovy`) and test directories above `src` still mark test code. <!-- test: packages/codex/tests/source-directory-names.test.ts::an edit of a test file gets no source guidance -->
