---
"@getkibi/cli": patch
"@getkibi/core": patch
"@getkibi/runtime": patch
"@getkibi/mcp": patch
---

<!-- release: behaviour -->

**One YAML reader and writer for the CLI, the runtime and the MCP server.** Kibi reads YAML with `js-yaml` and writes it with `yaml` v2, and `gray-matter` is removed from these packages. A rewritten file can quote some strings differently. Kibi refuses a mapping entry with an empty or null key, such as a front matter line that lost its key. <!-- test: packages/cli/tests/consumer/yaml-rewrite.test.ts::sync refuses a front matter line that lost its key -->

Timestamps that Kibi rewrites are written in UTC with a `Z`. <!-- test: packages/cli/tests/consumer/yaml-rewrite.test.ts::a coordinate refresh writes unquoted timestamps back as UTC with a Z -->

Entity fields and relationship types are now declared once, as Zod schemas, from which `entities.pl`, `relationships.pl` and the table that serializes entities are generated at build time.
