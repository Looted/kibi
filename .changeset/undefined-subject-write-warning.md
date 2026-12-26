---
"@getkibi/cli": minor
"@getkibi/runtime": patch
"@getkibi/mcp": patch
---

<!-- release: new -->

**Kibi warns while you write a claim on an undefined subject.** `kb_upsert` of a fact, or of a requirement that links one, names the archived or missing subject and the nearest existing ones, and retiring a subject fact names the claims left on its key. <!-- test: packages/cli/tests/consumer/grounded-subjects.test.ts::a claim grounded on an undefined subject is warned on write and reported from schema 24 --> The write still succeeds.

Technical summary: the notes come from the subject-layer warnings of the upsert operation and are read from the authored fact files; they need KB schema 16, the schema that introduced the subject layer.
