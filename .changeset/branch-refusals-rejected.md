---
"@getkibi/agent-core": patch
"@getkibi/cli": patch
"@getkibi/mcp": patch
"@getkibi/runtime": patch
"kibi-claude": patch
"@getkibi/codex": patch
"@getkibi/cursor": patch
"kibi-zcode": patch
"kibi-antigravity": patch
---

<!-- release: fix -->

**Refused `kibi branch restore` and `kibi branch migrate` calls are typed rejections.** An invalid branch name, an existing target store, a missing quarantined or legacy store, a store identity that does not match, a `--to` that is not the active branch, an unsupported migration and a missing or wrong approval hash keep their messages and now carry the codes `INVALID_BRANCH_NAME`, `BRANCH_STORE_EXISTS`, `BRANCH_STORE_NOT_FOUND`, `BRANCH_IDENTITY_MISMATCH`, `BRANCH_MIGRATION_UNSUPPORTED` and `BRANCH_MIGRATION_APPROVAL`. Anonymous telemetry counts them as `rejected` answers instead of crashes.
