---
"@getkibi/cli": minor
---

<!-- release: behaviour -->

**A merge can no longer drop a firm requirement's code link unnoticed.** `kibi check --staged` refuses a merge commit whose result lost an `implements` or `covered_by` link to a firm requirement, also when the manifest comes straight from the merged branch. <!-- test: packages/cli/tests/commands/check-staged-gate-cli.test.ts::refuses a merge that lost a firm requirement's implements link -->
