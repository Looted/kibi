---
"@getkibi/cli": patch
"@getkibi/runtime": patch
---

<!-- release: internal -->

**Library primitives for judging test oracles and symbol execution.** `@getkibi/cli/operations` and `@getkibi/runtime` export `analyzeTestOracleStrength`, `parseLcovExecutedLines`, `verifyTraceCoverage` and `planSymbolSpanMicroMutations`. No Kibi command, check, hook or proof step calls them.

### Technical summary

- The oracle analyzer reads the test file's syntax tree and reports tests with no assertion. <!-- test: packages/cli/tests/operations/oracle-strength-and-trace.test.ts::reports tests that assert nothing -->
- A never-called arrow function whose declaration line ran on import is not counted as executed, and LCOV paths are resolved against an explicit coverage root. <!-- test: packages/cli/tests/operations/oracle-strength-and-trace.test.ts::does not count an import as a call, and resolves package-relative paths -->
- The micro-mutation planner lists each `===`, `!==`, `<`, `<=`, `>`, `>=`, `&&`, `||`, `true` and `false` of a symbol span with its column, and none in types or strings or comments. <!-- test: packages/cli/tests/operations/oracle-strength-and-trace.test.ts::plans every operator on each line, with columns, from code only -->
