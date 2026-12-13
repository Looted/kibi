---
"@getkibi/cli": patch
"@getkibi/mcp": patch
"@getkibi/runtime": patch
---

<!-- release: behaviour -->

**`kb_record` reads the common near-miss shapes, and a rejected write says how to retry.** `kb_record` now accepts `code` as one object or as `"file#symbol"` or `"file:symbol"` strings (a code entry that names only a file is rejected with a placeholder listing the file's declarations, never linked to a declaration Kibi picked), `origin.ref` for `quote` and `rationale` for `why`, and ignores `type`, `title` and `tags`; the result shows `normalizedInput` and `aliasesApplied`. A statement a current requirement already has returns that requirement and writes nothing; what the call carried beyond it (a human `saidBy` or `quote`, another reason, code or a test not linked to it) is listed as `notRecorded`, with the `kb_upsert` that records it or the question for a firm change. A rejected `kb_record`, `kb_upsert` or `kb_review_firm_edit` lists every failing field and carries a retry input in `nextActions`, with a named placeholder for each value only the caller can give, and `kb_record` and `kb_upsert` return `nextActions` once instead of up to three times.

Technical summary: `normalizeRecordInput` in `operations/mutation/record-input.ts` runs before validation on the MCP and CLI JSON routes through the new `inputRecovery` hook on `OperationSpec`; the advertised schema is unchanged apart from an optional `code[].symbol`. `RetryAction` rides on `InputError` and `KbRejection`. A `kb_record` that now returns `already_recorded` or is rejected for `saidBy` `user` without a `quote` used to write or fail later.
