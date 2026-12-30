---
"@getkibi/cli": patch
---

<!-- release: fix -->

**A merge with a dangling link gets a finding, not a crash.** When one side of a merge deletes an entity the other side links to, `kibi check --staged` now refuses the commit with a `no-dangling-refs` finding naming both ends, instead of stopping on "Snapshot relationship has a missing endpoint". <!-- test: packages/cli/tests/commands/check-staged-gate-cli.test.ts::refuses a merge whose link lost its endpoint with a coded finding -->
