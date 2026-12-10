---
"@getkibi/agent-core": patch
"@getkibi/cli": patch
"@getkibi/runtime": patch
---

<!-- release: new -->

**A requirement linked only to configuration names the code that reads it.** When `kb_record` or `kb_upsert` leaves a requirement linked only to symbols in configuration files, the result now lists the functions that read those settings and asks, in `warnings` and `nextActions`, that the one applying the rule be linked too.

A configuration file is one whose name ends in the word `config`, `configuration`, `settings` or `conf` (`config.ts`, `billing.config.ts`, `db-config.ts`, `appSettings.ts`), one inside a directory named exactly `config`, `configs`, `configuration` or `settings` (`src/config/db.ts`), or an `.env`-style file; a name that only starts with the word, such as `config-links.ts` or `configParser.ts`, is code about configuration and does not count. For each linked configuration symbol, the readers are the functions of non-configuration, non-test source files that mention its name or, for an object literal, a property key of at least six characters; up to five are listed with their files. A requirement that is also linked to a symbol outside configuration files gets nothing added. The note is advice, so the action is not required, and the MCP tool descriptions are unchanged.

Technical summary: `configurationOnlyNote` in `operations/mutation/config-links.ts` reads the requirement's implementing records from the symbols manifest, scans the files Git tracks (or the files on disk without Git) under a two-second, 4000-file limit, and `executeUpsertRequest` appends its note through `noteActions`; `isConfigurationFile`, `isTestFile` and `settingKeys` live in `@getkibi/agent-core/config-settings`, shared with the read hooks.
