---
"@getkibi/cli": patch
"@getkibi/runtime": patch
---

<!-- release: fix -->

**`kb_search` reads a file named by absolute path, or with backslashes, as the workspace's own file.** Agents get absolute paths from their read and edit tools, and Windows tools print backslashes, but only a repository-relative `src/auth/login.ts` anchored the search to that file: `/work/app/src/auth/login.ts` turned its directory names into uncovered words, made a strong search weak and named no governing requirement. The question is now rewritten before the search so `/work/app/src/auth/login.ts`, `C:\work\app\src\auth\login.ts` and `src\auth\login.ts` all behave like `src/auth/login.ts`. A path outside the workspace is left as written.

Technical summary: `relativizeQuestionPaths` (`cli/src/intent-search.ts`) turns backslash paths into slash paths and strips the workspace root; `executeSearch` applies it to the question before anchors, topic and ranking are derived.
