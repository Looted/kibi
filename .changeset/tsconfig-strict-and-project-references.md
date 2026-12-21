---
"@getkibi/cli": patch
"@getkibi/mcp": patch
"@getkibi/runtime": patch
"kibi-vibe": patch
---

<!-- release: internal -->

**Unified strict TypeScript baseline and incremental `tsc -b` project references.** Workspace packages, plugin test suites, scripts, and E2E suites now share a single `tsconfig.base.json` strictness baseline and build through one incremental `tsc -b` project-reference graph.

- `tsconfig.base.json` defines the shared strict compiler baseline (`strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `noImplicitReturns`, `noFallthroughCasesInSwitch`, `noImplicitOverride`, `noPropertyAccessFromIndexSignature`, `verbatimModuleSyntax`, `declaration`, `declarationMap`) inherited across workspace, test, script, and E2E configurations.
- `packages/vibe/tsconfig.json` drops `noImplicitAny: false`, `noUncheckedIndexedAccess: false`, and `exactOptionalPropertyTypes: false`; `packages/cli/tsconfig.json` and `packages/mcp/tsconfig.json` narrow `exclude` from `src/**/*test*` to `src/**/*.test.ts` so `src/proof/command-test-report.ts` compiles under `packages/cli`; and `packages/runtime`, `tsconfig.plugin-tests.json`, and `scripts/tests/*.ts` join `tsc -b` (`package.json#scripts.typecheck`).
