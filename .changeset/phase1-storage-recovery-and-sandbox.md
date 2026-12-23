---
"@getkibi/cli": patch
"@getkibi/core": patch
"@getkibi/runtime": patch
---

<!-- release: behaviour -->

**Preserved subject hierarchies and safer rebase and recovery handling.** `kibi sync` and `kb_upsert` keep authored subject hierarchy links and front matter, and branch attachment and bootstrap recovery no longer write over state they cannot see.

- `kibi sync` persists `part_of`, `kind_of` and `distinct_from` on `fact_kind: subject` entities and keeps `rule_ir`, `argument_constants`, `argument_aliases` and `origin` as raw JSON when reading stored triples.
- `kb_upsert` handles a UTF-8 BOM, a `---` inside a value, backslash-escaped entity IDs and quoted commas in Prolog lists. When it rewrites a document that starts with a BOM, the BOM is dropped.
- Branch resolution detects an active `git rebase` (`.git/rebase-merge` and `.git/rebase-apply`, linked worktrees included), so a rebase paused at another branch tip attaches the read-only detached snapshot. <!-- test: packages/cli/tests/consumer/phase1-storage-sandbox-and-rebase.test.ts::an active git rebase paused on another branch tip stays detached instead of attaching that branch store -->
- Bootstrap `kb_apply_plan` treats only a missing recovery journal as a first attempt and refuses the initial application when an existing journal cannot be read. <!-- test: packages/cli/tests/consumer/phase1-storage-sandbox-and-rebase.test.ts::bootstrap apply refuses to overwrite an unreadable existing recovery journal -->
- The engine `check` command now runs only the rule named in `rule` (hyphenated names included); before, the name was validated and every check ran.
- On Windows the engine keeps its PID and start-lock files under the pipe's name. For this release it also waits for, and cleans up, the files a daemon of the previous release wrote under the old names.

<!-- differential: gates-sync-subject-hierarchy -->
