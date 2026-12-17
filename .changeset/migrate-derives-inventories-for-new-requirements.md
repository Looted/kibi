---
"@getkibi/cli": patch
---

<!-- release: fix -->

**`kibi migrate` derives the inventory of a requirement that is not committed yet.** A requirement an older Kibi wrote and nobody committed (untracked, or staged as new) was skipped because this workspace had already compiled it, so after "Migration complete" the first commit was refused: the staged gate demands a proposition inventory of every requirement HEAD does not contain, and `kibi sync`, `kibi check` and `kibi doctor` all said the project was clean. Migrate now derives the inventory of every requirement that states none and is absent from HEAD, as well as those sync would refuse. A requirement HEAD holds under the legacy `documentation/requirements/` is the one the migration moves, so it counts as committed. A repository without a commit is unchanged: its first commit has no parent and sync takes its sources as a baseline.

Technical summary: `commitInventoryDemand` (`cli/src/commands/sync/inventory-demand.ts`) is `syncInventoryDemand` or "no `requirements/<name>.md` in `git ls-tree HEAD`"; `planInventoryRederivation` uses it by default.
