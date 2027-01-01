---
"@getkibi/plugin-sdk": minor
---

<!-- release: new -->

**The plugin SDK adds the `kibi.schema-objects.v1` capability and the `kibi.schemas` configuration.** <!-- test: packages/plugin-sdk/tests/schema-objects.test.ts::is a known capability and keeps snapshot bound to its provider --> A provider of it answers what a schema's migrations leave behind.

- The capability is activated in `augment` mode. <!-- test: packages/plugin-sdk/tests/schema-objects.test.ts::activates only in augment mode -->
- A `kibi.schemas` entry names migration globs, a dialect (`postgresql` or `sqlite`), extensions and excluded files. <!-- test: packages/plugin-sdk/tests/schema-objects.test.ts::is read with or without plugins -->
- Each object of a snapshot carries its name, its definition, the file that last changed it and, for tables, columns and foreign keys, its data. <!-- test: packages/plugin-sdk/tests/schema-objects.test.ts::keeps the data of a table, column and foreign key -->
