---
"@getkibi/cli": minor
"@getkibi/runtime": minor
---

<!-- release: new, highlight -->

**Deterministic test-plan derivation (`kibi derive-test-plan` / `kibi testgen`).** Kibi now emits versioned `kibi.test-plan.v1` plans from any `REQ-*` or `ADR-*` entity, bundling paginated uncovered obligations, `kb_apply_plan`-ready `SCEN-*`/`TEST-*` batches, a forbidden-mock `SYM-*` manifest, and language-aware templates (`fast-check`, `hypothesis`, `proptest`, `plunit`).

### Technical summary

- Added `packages/cli/src/operations/test-plan/derive-test-plan.ts` exporting `deriveTestPlan` and `TEST_PLAN_VERSION` (`kibi.test-plan.v1`), re-exported through `@getkibi/runtime`. <!-- test: packages/cli/tests/operations/derive-test-plan.test.ts::emits deterministic kibi.test-plan.v1 with applyPlanBatches and forbiddenMockSymbols -->
- Added language-aware test templates for TypeScript (`fast-check`), Python (`hypothesis`), Rust (`proptest`), and Prolog (`plunit`). <!-- test: packages/cli/tests/operations/derive-test-plan.test.ts::renders language-aware templates for python, rust, and prolog -->
- Added CLI command `kibi derive-test-plan <entityId>` (alias `kibi testgen`) in `packages/cli/src/commands/derive-test-plan.ts` and `packages/cli/src/cli-register-reporting.ts`.
