---
"@getkibi/cli": minor
---

<!-- release: behaviour -->

**The commit gate refuses a cut requirement title and a key-shaped fact title.** <!-- test: packages/cli/tests/consumer/short-titles-migration.test.ts::refuses a new cut requirement title and key-shaped fact title, and takes them once migrated --> `kibi check --staged` now blocks a commit that adds or retitles a requirement whose title ends in an ellipsis, or a fact titled `key = value` or `... clause 2`; write a real title or run `kibi migrate --yes`. Titles already committed and left as they are stay accepted. <!-- test: packages/cli/tests/consumer/short-titles-migration.test.ts::refuses a new cut requirement title and key-shaped fact title, and takes them once migrated -->

The case facts that a repair plan drafts are now titled by the case they state, not by `key <= value`. <!-- test: packages/cli/tests/public-mutation/operations/repair-plan.mutation.test.ts::drafts case skeletons for uncovered cases -->
