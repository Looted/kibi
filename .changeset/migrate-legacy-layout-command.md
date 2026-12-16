---
"@getkibi/cli": patch
---

<!-- release: fix -->

**`kibi migrate --yes` on a legacy branch-storage layout names commands that work.** The refusal told the person to run `kibi branch migrate --from <old> --to <new> --apply`, which refuses in turn because it needs the approval hash of its preview. It now names the preview command, the `--apply --approval-hash <hash>` form, and the `kibi migrate` plan with `kibi migrate --apply-safe <hash>`, which moves the store, drops the old `.kb/` ignore line and migrates the schema in one step.

Technical summary: `resolveMigrationBranch` in `cli/src/commands/migrate.ts` words the refusal for the same-identity legacy storage move.
