---
"@getkibi/cli": patch
"@getkibi/runtime": patch
---

<!-- release: fix -->

**`kibi branch restore` brings back stores `kibi gc` quarantined from the old layout.** A legacy literal-named store that `kibi gc --force` quarantined is restored to its legacy path when its quarantine record names that path for the requested `--branch`, and the command prints the `kibi branch migrate` preview to run next. A quarantined store with no identity manifest and no such record is refused with `BRANCH_IDENTITY_MISMATCH`, and an occupied legacy path with `BRANCH_STORE_EXISTS`. Restoring a store that has an identity manifest is unchanged.
