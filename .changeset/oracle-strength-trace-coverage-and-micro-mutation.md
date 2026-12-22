---
"@getkibi/cli": minor
"@getkibi/runtime": minor
---

<!-- release: new, highlight -->

**Test-oracle strength analysis, trace-verified `covered_by`, and symbol-span micro-mutation planning.** Kibi now inspects test suites for zero-assertion tests, tautologies, unguarded conditional assertions, and forbidden mocking of target `implements`/`constrained_by` symbols, verifies LCOV/V8 line-trace execution across `covered_by` symbol spans (with explicit `coverageTrace: "uninstrumented"` fallback), and plans coordinate-scoped micro-mutations strictly inside `[sourceLine, sourceEndLine]`.

### Technical summary

- Added `packages/cli/src/operations/proof/test-oracle-strength.ts` (`analyzeTestOracleStrength`) rejecting zero-assertion tests, tautologies, unguarded conditional assertions, and forbidden target mocks. <!-- test: packages/cli/tests/operations/oracle-strength-and-trace.test.ts::rejects zero-assertion, tautological, unguarded conditional, and forbidden-mock tests -->
- Added `packages/cli/src/operations/proof/trace-coverage.ts` (`parseLcovExecutedLines`, `verifyTraceCoverage`, `planSymbolSpanMicroMutations`) verifying dynamic line execution across `covered_by` spans and planning `[sourceLine, sourceEndLine]` micro-mutations. <!-- test: packages/cli/tests/operations/oracle-strength-and-trace.test.ts::verifies executed lines inside production symbol spans and reports uninstrumented explicitly -->
- Re-exported oracle-strength, trace-coverage, and micro-mutation APIs from `@getkibi/runtime`. <!-- test: packages/cli/tests/operations/oracle-strength-and-trace.test.ts::plans micro-mutations strictly within [sourceLine, sourceEndLine] -->
