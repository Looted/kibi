---
"@getkibi/cli": minor
"@getkibi/core": minor
"@getkibi/mcp": minor
"@getkibi/runtime": minor
---

<!-- release: new -->

**Derive a test plan from a requirement (`kibi derive-test-plan` / `kibi testgen`).** For a requirement or ADR, Kibi returns a versioned `kibi.test-plan.v1` plan from its typed claims: a page of obligations with their coverage, `kb_upsert` inputs for the uncovered ones, the linked production symbols that tests must not mock, and a test template that fails until implemented. The plan writes nothing. The same plan is `kb_model` with `mode: "test-plan"` over MCP and the `kibi model` JSON route.

- Applying the specs in order gives draft scenarios, the facts they assume and a draft test; once the scenarios are active, their obligations count as covered. <!-- test: packages/cli/tests/consumer/derive-test-plan.test.ts::drafts specs kb_upsert accepts, which cover their obligations once active -->
- The templates for TypeScript, Python, Rust and Prolog hold one failing test per open obligation. <!-- test: packages/cli/tests/consumer/derive-test-plan.test.ts::writes a template that fails until implemented -->
- `--uncovered-only` filters before paging, and the JSON route answers with the same plan as the command. <!-- test: packages/cli/tests/consumer/derive-test-plan.test.ts::pages only uncovered obligations and answers the JSON route alike -->
- A `--limit` outside 1-200, a negative `--offset`, an entity that is not a requirement or ADR and an unknown id are refused. <!-- test: packages/cli/tests/consumer/derive-test-plan.test.ts::refuses bad paging, other entity types and unknown ids -->
- The engine forwards only read-only typed RPC methods to its clients. <!-- test: packages/cli/tests/engine-daemon-inprocess.test.ts::forwards only read-only typed RPC methods -->
