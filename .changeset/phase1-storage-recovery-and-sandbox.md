---
"@getkibi/cli": patch
"@getkibi/core": patch
"@getkibi/runtime": patch
---

<!-- release: fix -->

**Preserved subject hierarchies, delta-sync receipt checks, and safer rebase and recovery handling.** `kibi sync`, `kb_upsert`, `kb_apply_plan`, and branch attachment now preserve authored subject hierarchy links and frontmatter delimiters while keeping branch stores and recovery journals isolated during incremental syncs and active Git rebases.

- `kibi sync` persists `part_of`, `kind_of`, and `distinct_from` string arrays on `fact_kind: subject` entities and keeps `rule_ir`, `argument_constants`, `argument_aliases`, and `origin` as raw JSON literals when reading stored triples.
- Incremental `kibi sync` checks existing `TEST-*` entities against stored `proof_receipts` and refuses shortened receipt histories instead of allowing append-only violations until `--rebuild`. <!-- test: packages/cli/tests/consumer/phase1-storage-sandbox-and-rebase.test.ts::incremental kibi sync refuses shortened proof receipt history on an existing test -->
- `kb_upsert` and `parsePrologList` handle UTF-8 BOM headers, mid-scalar `---` lines, backslash-escaped entity IDs, and quoted commas in Prolog list bindings without truncating YAML frontmatter or splitting quoted items.
- Branch resolution detects active `git rebase` state (`.git/rebase-merge` and `.git/rebase-apply`, including linked worktrees) so a rebase paused at another branch tip attaches the read-only detached snapshot and refuses `kibi sync` writes against that branch store, while `copyCleanSnapshot` excludes volatile lock and branch metadata files. <!-- test: packages/cli/tests/consumer/phase1-storage-sandbox-and-rebase.test.ts::an active git rebase paused on another branch tip stays detached instead of attaching that branch store -->
- Bootstrap `kb_apply_plan` treats only `ENOENT` on the recovery journal path as a first attempt and refuses initial application when an existing journal path fails to read with another filesystem error. <!-- test: packages/cli/tests/consumer/phase1-storage-sandbox-and-rebase.test.ts::bootstrap apply refuses to overwrite an unreadable existing recovery journal -->
- The branch engine daemon socket refuses single-quoted callable goals, zero-arity `halt`/`abort`/`break`, `=..`, arbitrary `call`/`apply`, and data-masked predicate names, aligns Windows PID and start-lock paths on the canonical workspace key, and supports hyphenated `engine.check.rule` names. <!-- test: packages/cli/tests/consumer/phase1-storage-sandbox-and-rebase.test.ts::the branch engine socket refuses quoted functor, zero-arity, and data-masked escape goals -->

<!-- differential: gates-sync-subject-hierarchy -->
