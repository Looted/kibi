---
"@getkibi/cli": patch
"@getkibi/core": patch
"@getkibi/runtime": patch
"@getkibi/mcp": patch
---

<!-- release: behaviour -->

**One YAML reader and writer for the CLI, the runtime and the MCP server.** Kibi reads YAML with `js-yaml` and writes it with `yaml` v2, and `gray-matter` is removed from these packages. A rewritten file can quote some strings differently. Kibi refuses a mapping entry whose key was left out or reads as null, such as a front matter line that lost its key in an entity file. <!-- test: packages/cli/tests/consumer/yaml-rewrite.test.ts::sync refuses a front matter line that lost its key --> The runtime reads the front matter of Kibi's bundled skills with the same reader. A quoted empty key that `kibi upsert` writes is read back by `kibi sync`. <!-- test: packages/cli/tests/consumer/yaml-rewrite.test.ts::sync reads the empty key that an upsert wrote -->

Text that a YAML 1.1 reader takes for a boolean or a base-60 number, such as `on`, `no` or `12:30`, is written quoted. <!-- test: packages/cli/tests/utils/yaml-reader-parity.test.ts::the writer quotes text a YAML 1.1 reader would not take as text --> A symbol upsert quotes it in `symbols.yaml` too, and leaves the other entries as authored. <!-- test: packages/cli/tests/consumer/yaml-quoted-words.test.ts::a symbol upsert quotes the words it writes and leaves other entries alone -->

Timestamps that Kibi writes are in UTC with a `Z`, and an edit leaves the timestamps it does not change as written. <!-- test: packages/cli/tests/consumer/yaml-rewrite.test.ts::a coordinate refresh writes unquoted timestamps back as UTC with a Z --> A timestamp sent to `kibi upsert` with an offset or with no zone, read as UTC, is stored and written that way too, and a date without a time stays a date. <!-- test: packages/cli/tests/consumer/yaml-rewrite.test.ts::an upsert writes sent timestamps in UTC and keeps the ones it does not change -->

Entity fields and relationship types are now declared once, as Zod schemas, from which `entities.pl`, `relationships.pl` and the table that serializes entities are generated at build time.
