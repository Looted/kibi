---
"@getkibi/cli": patch
"@getkibi/runtime": patch
---

<!-- release: fix -->

**A weak `kb_search` that names a symbol recorded in several files points at the action it offers.** The note said to read what is linked to that code with `kb_query sourceFile (see nextActions)`, but for a symbol that lives in several files no file is chosen and `nextActions` holds a `kb_search` with the files as `sourceLocations` instead. The note now says to search again with `sourceLocations` for the file the person will change; the note for a symbol in one file is unchanged.

Technical summary: `executeDecisionSearch` in `cli/src/public/operations/discovery-executors.ts` picks the weak and abstained notes by whether the question named one file or an ambiguous symbol.
