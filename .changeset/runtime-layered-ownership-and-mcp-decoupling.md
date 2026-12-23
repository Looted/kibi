---
"@getkibi/cli": patch
"@getkibi/runtime": minor
"@getkibi/mcp": patch
---

<!-- release: internal -->

**`@getkibi/mcp` imports the shared runtime instead of the CLI.** `@getkibi/mcp` no longer declares `@getkibi/cli`, `js-yaml`, `gray-matter`, `cli-table3` or `commander`; `@getkibi/runtime` bundles the CLI code it re-exports.

- No source file under `packages/runtime/src` imports a CLI command module directly, and the MCP sources and tests import nothing from `@getkibi/cli`. <!-- test: packages/runtime/tests/layer-boundaries.test.ts::packages/mcp/src and packages/mcp/tests have zero @getkibi/cli imports -->
- `@getkibi/runtime` exports the CLI's `parseYaml` and `stringifyYaml`, and the MCP symbol refresh writes YAML through them.
- The bundled skills are found beside the runtime bundle, so `getSpec("kb_skills_list")` from `@getkibi/runtime` lists them.
- `ADR-runtime-layered-ownership` supersedes `ADR-002`.
