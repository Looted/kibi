---
"@getkibi/cli": minor
---

<!-- release: new, highlight -->

**A requirement can link to a database object.** <!-- test: packages/cli/tests/consumer/sql-schema-object-links.test.ts::implementedBy links an object, and sync and check accept the record --> With `@getkibi/plugin-sql` and `package.json#kibi.schemas`, `kb_record` and `implementedBy` take a name such as `policy documents.tenant_isolation`, so a rule points at the object and not at the migration file that once made it. Nothing watches the object yet.

- `kb_record` takes a schema object as code. <!-- test: packages/cli/tests/consumer/sql-schema-object-links.test.ts::kb_record links a rule to a schema object -->
- An unknown name is refused with the nearest names. <!-- test: packages/cli/tests/consumer/sql-schema-object-links.test.ts::an unknown object name is refused with the nearest names -->
- A name that several objects go by is refused with each full name. <!-- test: packages/cli/tests/consumer/sql-schema-object-links.test.ts::a name that several kinds go by is refused with each full name -->
- A migration that does not run is refused with its file and the database message. <!-- test: packages/cli/tests/consumer/sql-schema-object-links.test.ts::a migration that does not run is refused, naming file and message -->
- Without the plugin a schema object link is refused with what to install. <!-- test: packages/cli/tests/consumer/sql-schema-object-links.test.ts::without the plugin a schema link is refused and a code link works -->
- The record follows the object to the migration that last changed it. <!-- test: packages/cli/tests/consumer/sql-schema-object-links.test.ts::linking again moves the one record to the migration that last changed the object -->
- Two names of one object in one call make one record. <!-- test: packages/cli/tests/consumer/sql-schema-object-links.test.ts::two names of one object in one call make one record -->
- After a squash, linking the object again moves the same record. <!-- test: packages/cli/tests/consumer/sql-schema-object-links.test.ts::after a squash check names the gone file and linking moves the record -->
- This also holds for migrations in folders of their own. <!-- test: packages/cli/tests/consumer/sql-schema-object-links.test.ts::a squash of migrations in folders of their own moves the record -->
- A squash of one database leaves the records of another alone. <!-- test: packages/cli/tests/consumer/sql-schema-object-links.test.ts::a squash of one database never takes the record of another -->
- The call offered after a refused `planned` object is accepted. <!-- test: packages/cli/tests/consumer/sql-schema-object-links.test.ts::the retry kb_record offers for a planned object is accepted -->
