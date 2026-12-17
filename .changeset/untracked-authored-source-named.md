---
"@getkibi/cli": patch
"@getkibi/runtime": patch
---

<!-- release: fix -->

**A hand-written requirement file Git does not track is named, not silently ignored.** `kibi sync` compiles tracked sources only, so an untracked `.kb/` file printed "no changes", `kibi status` said fresh, and `kb_search` asked for a sync that changed nothing. Sync now prints a note naming each such file with `git add <file>`, `kibi status` and `kb_status` report it as the stale reason `untracked_authored_source`, and `kb_search` gives the same fix instead of "Run `kibi sync`". A file `kb_upsert` wrote has a pending-source receipt and is not affected.

Technical summary: `untrackedAuthoredSourceReasons` lists untracked `.md` files under the entity lanes that no pending-source receipt covers; it feeds the sync note, the status stale reasons and the search freshness reasons, where it replaces the `unindexed_corpus_entity` reason of the same file.
