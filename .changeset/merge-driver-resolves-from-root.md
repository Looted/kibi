---
"@getkibi/cli": patch
---

<!-- release: fix -->

**`kibi hooks install` no longer sets a merge driver that cannot run.** When Kibi is installed in a member folder rather than at the repository root, the driver it set (`npm exec --no -- kibi ...`) failed, so every merge of `.kb/symbols.yaml` and the relationship shards reported a conflict. It now runs the command once from the repository root before writing it, falls back to the `kibi` installed in a member folder, and leaves `merge.kibi.driver` unset (saying so) when nothing runs. `kibi doctor` warns when a configured `kibi merge-driver` command does not run.

Technical summary: `resolveKibiDriverCommand` probes `<runner> --version` for the lockfile's runner and then for each tracked member folder's `node_modules/.bin/kibi`; `setMergeDriver` returns `unresolved` when none answers. `manifestMergeDriverGaps` reports `MERGE_DRIVER_BROKEN_GAP` for a configured driver whose runner ends in `kibi` and does not run; a driver of any other shape is left alone.
