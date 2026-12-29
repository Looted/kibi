---
"@getkibi/cli": minor
---

<!-- release: behaviour -->

**A merge can no longer drop a code link unnoticed.** `kibi check --staged` warns about every `implements` or `covered_by` link a merge commit drops, naming the symbol, link type and target, and refuses the merge when the drop breaks a firm requirement's rule, also when the manifest comes straight from one side. <!-- test: packages/cli/tests/commands/check-staged-gate-cli.test.ts::refuses a merge that lost a firm requirement's implements link --> A link HEAD had already removed is not counted, nor is one the merged branch removed with an accepted firm-edit review. <!-- test: packages/cli/tests/commands/check-staged-gate-cli.test.ts::passes a merge of a branch that reviewed its own unlink -->
