---
"@getkibi/core": patch
"@getkibi/cli": minor
"@getkibi/agent-core": patch
"@getkibi/runtime": patch
"@getkibi/mcp": patch
"kibi-claude": patch
"@getkibi/codex": patch
"@getkibi/cursor": patch
"kibi-zcode": patch
"kibi-antigravity": patch
"kibi-vibe": patch
"@getkibi/opencode": patch
---

<!-- release: behaviour -->

**Claims grounded on a subject nobody defines are now reported, and the KB schema moves to 24.** Run `kibi migrate` once; it rewrites no file and only records schema 24. From then on `claim-subject-undefined` also covers the subject facts a current requirement constrains and the facts it grounds claims on (observation and meta facts are left alone), and an archived subject fact defines nothing; run `kibi check`, then reactivate or define each subject it names, or move the fact to an existing one. <!-- test: packages/cli/tests/consumer/grounded-subjects.test.ts::a claim grounded on an undefined subject is warned on write and reported from schema 24 --> A knowledge base that has not taken the upgrade is judged as before. <!-- test: packages/cli/tests/consumer/grounded-subjects.test.ts::a claim grounded on an undefined subject is warned on write and reported from schema 24 --> Everyone on the project needs this release or later, because an older Kibi asks to be upgraded when it meets a schema 24 knowledge base.

Technical summary: `LATEST_KB_SCHEMA_VERSION` is 24 and the migration plan gains the no-op step `grounded-subjects-v24` (23 to 24), which sets `schemaVersion` in `.kb/manifest.json` and prints the "Schema 24" note (`groundedSubjectsNote`). The new findings come from `domain_subjects:check_grounded_subject_undefined/1`, run under the `claim-subject-undefined` rule from schema 24, so the staged commit gate reports them on the requirements a commit stages. `kibi check --staged` and `--changed` judge the staged tree at the schema its own manifest declares, so a knowledge base below schema 24 is not refused at commit. <!-- test: packages/cli/tests/consumer/grounded-subjects.test.ts::the commit gate and a range check judge at the manifest's schema -->
