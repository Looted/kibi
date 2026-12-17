---
"@getkibi/cli": patch
---

<!-- release: fix -->

**`kibi hooks install` wires the manifest merge driver.** A fresh clone has the checked-in `.gitattributes` routing `.kb/symbols.yaml` to `merge=kibi` but not the `merge.kibi.driver` setting Git keeps outside the repository's files, so parallel branch merges fell back to line conflicts until someone ran `git config` by hand. Now, when the manifests are routed to `merge=kibi` and no driver is configured, `kibi hooks install` (and the `prepare` step that runs it) sets it in the repository's own Git config to the project-local `kibi merge-driver` command and says so. A value already set, here or globally, is never overwritten, and the global config is never written.

Technical summary: `setMergeDriver` (`cli/src/utils/merge-driver-setup.ts`) checks `git check-attr merge .kb/symbols.yaml` and `git config --get merge.kibi.driver`, then runs `git config --local merge.kibi.driver "<localKibiCommand> merge-driver %O %A %B"`. `hooksInstallCommand` calls it after the initialized check and before the hook-manager check, so a hook manager owning the hooks does not skip it.
