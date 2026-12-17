---
"@getkibi/cli": patch
---

<!-- release: fix -->

**`kibi gc --force` no longer leaves `.kb/quarantine/` to be committed.** The stores it sets aside are compiled copies that `kibi branch restore` reads, but the directory showed up as untracked, so the `git add .kb` that `kibi migrate` recommends committed a compiled store that every clone would then offer to restore. The canonical `.gitignore` block now lists `.kb/quarantine/`, `kibi init` and `kibi migrate` add it to an existing file, and `kibi gc --force` adds it before it moves a store.

Technical summary: `.kb/quarantine/` joins `CANONICAL_DERIVED_GITIGNORE_ENTRIES` in `cli/src/commands/init-helpers.ts`; `quarantineBranch` in `cli/src/commands/gc.ts` calls `updateGitIgnore` first.
