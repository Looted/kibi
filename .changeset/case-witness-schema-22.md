---
"@getkibi/core": patch
"@getkibi/cli": minor
"@getkibi/runtime": patch
"@getkibi/opencode": patch
"@getkibi/codex": patch
"@getkibi/cursor": patch
---

<!-- release: behaviour -->

**Everyone on a project needs this release: the KB schema moves to 22.** Run `kibi migrate` once; it rewrites no file and only records schema 22. A Kibi release before this one does not understand a proof receipt that records the inputs its test observed (`case_witnesses`): it leaves that test out of its compiled KB, reports it as quarantined (`SOURCE_EXTRACTION_FAILED`, "must NOT have additional properties") and `kibi check` blocks until the file is fixed. On a schema 22 KB such an older Kibi's `kibi migrate` stops with "Unsupported schemaVersion 22. Upgrade @getkibi/cli before migrating this KB"; its `kibi sync`, `kibi check` and `kibi status` do not say the schema is newer. Upgrade every machine, hook and CI job that runs Kibi on the project together, before anyone commits a receipt with witnesses.

Technical summary: `LATEST_KB_SCHEMA_VERSION` is 22 and the migration plan gains the no-op step `case-witnesses-v22` (21 to 22), which sets `schemaVersion` in `.kb/manifest.json` and prints the "Schema 22" note (`caseWitnessesNote`). The optional `case_witnesses` and `case_witnesses_truncated` fields on `kibi.proof-receipt.v2` need no data migration, so a project that never records witnesses loses nothing but the version number. A Kibi at schema 22 reads and migrates a schema 21 KB as before.
