---
"@getkibi/cli": patch
"@getkibi/runtime": patch
---

<!-- release: fix -->

**`kb_search` keeps a requirement whose source is quarantined, and says what to do about it.** A requirement file with invalid front matter used to vanish from `kb_search` while the store still held it, so a firm rule could look absent right before an edit, and every search ended with "Run `kibi sync`", which cannot lift a quarantine. Search now reads such a file's readable fields and body, names each matched requirement that comes from a quarantined source in `notes` with the fix `kibi sync` printed for it, and the stale-store diagnostic says that syncing again cannot lift a quarantine instead of repeating the advice. An invalid-YAML source is no longer told to rewrite the entity with `kb_upsert`, which fails on the same front matter.

Technical summary: `loadDecisionCorpus` reads an entity file whose front matter does not parse leniently (each top-level scalar line that parses on its own, plus the body; the cache version is bumped so earlier empty rows are re-read). `inspectQueryFreshness` returns the quarantined sources with their remediation, `staleStoreWarningNote` takes the reason codes, and `sourceExtractionRemediation` names the file edit for a YAML syntax error.
