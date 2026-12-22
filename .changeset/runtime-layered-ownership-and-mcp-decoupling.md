---
"@getkibi/runtime": minor
"@getkibi/mcp": patch
---

<!-- release: internal -->

**Decoupled `@getkibi/mcp` onto `@getkibi/runtime` and enforced layered runtime boundaries.** Superseded `ADR-002` with `ADR-runtime-layered-ownership`, removed `@getkibi/cli`, `js-yaml`, `gray-matter`, `cli-table3`, and `commander` from `@getkibi/mcp`, migrated all MCP tests and YAML parsing onto `@getkibi/runtime` and `yaml` v2, and updated `docs/architecture.md`.

- Enforced `packages/runtime/src` layer boundaries (`domain -> engine -> operations`, zero CLI command imports) and verified `@getkibi/mcp` has zero imports or dependencies on `@getkibi/cli`, `js-yaml`, `gray-matter`, `cli-table3`, or `commander`. <!-- test: packages/runtime/tests/layer-boundaries.test.ts::packages/mcp/src and packages/mcp/tests have zero @getkibi/cli imports -->
- Removed shadow declaration `packages/mcp/src/types/js-yaml.d.ts` and updated `docs/architecture.md` with `@getkibi/runtime`, `packages/antigravity`, `packages/vibe`, and the 28-operation catalog.
