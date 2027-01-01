---
"@getkibi/cli": minor
---

<!-- release: new -->

**`kibi review-firm-edit` records a review of a linked database object.** The receipt or sibling verdict binds to the object's definition, which Kibi reads by running the migrations through the SQL plugin.

- A review recorded before staging binds to the same definition as a staged one, whatever line endings the checkout uses. <!-- test: packages/cli/tests/consumer/sql-schema-object-review.test.ts::a review before staging binds as the staged one does -->
- A review of an object whose migrations do not run is refused. <!-- test: packages/cli/tests/consumer/sql-schema-object-review.test.ts::migrations that do not run are refused -->
- A review is refused where a migration lies behind a link that leaves the repository. <!-- test: packages/cli/tests/consumer/sql-schema-object-review.test.ts::a link that leaves the repository is refused -->
