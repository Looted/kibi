---
"@getkibi/cli": patch
---

<!-- release: fix -->

**The test oracle analyzer reports fewer tests that do assert.** A helper is now the one its name means where it is called, not another one of the same name in the file. <!-- test: packages/cli/tests/operations/oracle-strength-scope.test.ts::a later helper elsewhere does not take over an earlier one's name --> A call through an object literal of local functions, such as `{ a: first, b: second }[key]()`, is followed. <!-- test: packages/cli/tests/operations/oracle-strength-scope.test.ts::%s asserts -->

Technical summary: `analyzeTestOracleStrength` also credits a test that returns a `new Promise` whose every `resolve` comes after an assertion, and two adjacent `if`s with opposite conditions. <!-- test: packages/cli/tests/operations/oracle-strength-scope.test.ts::the other outcome rejects or times out --> A script's call to its own helper that keeps the callback to itself is not read as an unreadable test. <!-- test: packages/cli/tests/operations/oracle-strength-scope.test.ts::does not take a local function for a test declaration --> A body that a local wrapper passes to `test` is judged. <!-- test: packages/cli/tests/operations/oracle-strength-scope.test.ts::judges the body a local wrapper passes to test --> A finding names a test by its title's string values, or `<dynamic title>` when none can be read. <!-- test: packages/cli/tests/operations/oracle-strength-scope.test.ts::says a title is dynamic when nothing of it can be read -->
