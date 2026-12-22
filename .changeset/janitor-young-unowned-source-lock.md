---
"@getkibi/cli": patch
---

<!-- release: fix -->

**`kibi engine janitor --apply` keeps a source lock a writer is still publishing.** A source-authoring lock whose owner record is missing or unreadable is removed only once it is a minute old. A writer creates the lock directory and then writes its owner record, so a younger lock in that state can belong to a live write, which the janitor used to delete. <!-- test: packages/cli/tests/prolog/janitor.test.ts::keeps a missing-owner or corrupt lock younger than the grace, which a writer may still be publishing -->
