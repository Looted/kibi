---
"@getkibi/cli": minor
"@getkibi/runtime": minor
---

<!-- release: new -->

**A search that names code is searched with that code's file.** When a `kb_search` question names a symbol the knowledge base records (`fixtureFamily`, `fixtureFamily()`, a backticked name) or a repository-relative file path that a recorded symbol lives in, and passes no `sourceLocations`, Kibi now searches with those files as `sourceLocations`. The answer names the requirements linked to that code in `answer.governing[]`, and `queryAnalysis.inferredSourceLocations` lists each file with the symbol or path that named it, over MCP and the CLI route alike. Only exact names match; a symbol name that lives in several files is left out and listed in `queryAnalysis.ambiguousSymbols`, unless the question also names one of its files. A weak or abstained search whose question names known code now puts a `kb_query` of that file (or, for an ambiguous name, a `kb_search` with its files as `sourceLocations`) first among its next actions, ahead of listing the requirement titles. Before, the question was ranked by its words alone, and the requirement linked to the code's file was named only after the file was passed as `sourceLocations`.

Technical summary: `inferSourceAnchors` in `cli/src/search-anchors.ts` resolves code-shaped names (calls, backticked spans, camelCase, snake_case or dotted identifiers) and `questionPaths` against the `symbol` entities of the decision corpus; `executeSearch` passes the result on as `sourceLocations` for the decision search and the typed intent search.
