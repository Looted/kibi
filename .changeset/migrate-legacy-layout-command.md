---
"@getkibi/cli": patch
"@getkibi/mcp": patch
"@getkibi/runtime": patch
---

<!-- release: fix -->

**Every legacy branch-storage refusal names a command that works.** `kibi sync`, `init`, `branch ensure`, upsert, delete, `kb_apply_plan` and the CLI and MCP session notices told the person to run `kibi branch migrate --from <old> --to <new> --apply`, which refuses for lack of the approval hash. They now name the preview command and say to add `--apply --approval-hash <hash>`.

**`kibi migrate --yes` on a legacy branch-storage layout names commands that work.** The refusal told the person to run `kibi branch migrate --from <old> --to <new> --apply`, which refuses in turn because it needs the approval hash of its preview. It now names the preview command, the `--apply --approval-hash <hash>` form, and the `kibi migrate` plan with `kibi migrate --apply-safe <hash>`, which moves the store, drops the old `.kb/` ignore line and migrates the schema in one step.

Technical summary: `resolveMigrationBranch` in `cli/src/commands/migrate.ts` words the refusal for the same-identity legacy storage move; the other refusals are worded in `sync.ts`, `init.ts`, `branch.ts`, `operations/mutation`, `apply-plan.ts`, `cli-runtime.ts` and `mcp/src/runtime/mcp-runtime.ts`.
