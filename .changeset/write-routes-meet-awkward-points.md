---
"@getkibi/cli": patch
---

<!-- release: behaviour -->

**Writes work in a workspace whose path has non-ASCII letters, on a requirement under any file name, and with a path in any spelling.** These cases previously failed, wrote wrong paths, or left the engine unable to start.

- The SWI-Prolog engine starts in a folder with a non-ASCII name when the process runs under the POSIX locale or none (`LANG` unset); previously, starting the engine failed with "Prolog initialisation failed".
- `kb_review_firm_edit` finds a requirement by its `id` wherever its document lives, under another file name or in a sub-folder of `.kb/requirements`; previously, it failed with "is not a requirement in .kb/requirements".
- `kb_upsert` judges and rewrites a proof path only when the call sends it: a stored `../` or `./` path on a test is carried over as written, so a status-only update or a `kibi prove` receipt write keeps it intact. <!-- test: packages/cli/tests/consumer/stored-proof-paths.test.ts::a status-only update keeps the stored proof paths as written -->
- `kb_upsert` records a symbol's `sourceFile` as a plain workspace-relative path (`./src/a.ts` and `src\a.ts` become `src/a.ts`), and refuses a proof contract witness path or a proof binding `source_file` that is absolute or leaves the workspace instead of writing it. <!-- test: packages/cli/tests/consumer/stored-proof-paths.test.ts::a path the call sends is still refused and written plain -->
- `kb_author_impact_review` takes each file's `path` as `./src/a.ts`, `src\a.ts` or an absolute path inside the workspace; previously, it failed as not in the captured review inventory.
- `kb_record` asks `kb_check` for its files as workspace-relative paths, so a code entry spelled `src\a.ts` gets its verdict.

Behaviour change: a proof contract witness path or a proof binding `source_file` that a call sends as absolute or leaving the workspace is now refused; it was written before. <!-- test: packages/cli/tests/consumer/stored-proof-paths.test.ts::a path the call sends is still refused and written plain --> Paths already stored are not affected.
