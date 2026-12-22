---
"@getkibi/cli": patch
"@getkibi/plugin-builtin": patch
---

<!-- release: fix -->

**Other spellings of a path, sub-folders and non-ASCII names work like the usual ones.** Spellings and layouts that were silently mishandled now behave like the conventional ones.

- `kb_query sourceFile` takes the file in any spelling: with a leading `./`, with backslashes, or as an absolute path inside the workspace. It still filters by substring. An absolute path outside the workspace is refused (`VALIDATION_FAILED`, not retryable) instead of answering with no entities. <!-- test: packages/cli/tests/consumer/awkward-dimensions.test.ts::kb_query refuses an absolute path outside the workspace -->
- `kb_check sourceFiles` reads `./src/a.ts` and `src\a.ts` as `src/a.ts`; before, it scoped to nothing and hid the findings behind an omitted count.
- `kb_search` anchors a question that names a file whose path has letters or digits beyond ASCII (`src/zażółć.ts`).
- `kb_search` reads documents in sub-folders of a lane (`.kb/requirements/team/REQ-x.md`), as sync and check do.
- `kibi check --staged` judges a source file replaced by a directory as the file's removal, instead of failing with "Source analysis failed".
