---
"@getkibi/cli": minor
---

<!-- release: behaviour -->

**A merge can no longer drop a code link unnoticed.** `kibi check --staged` warns about every `implements` or `covered_by` link the merge resolution itself loses, naming the symbol, link type and target, and refuses the merge when the drop breaks a firm requirement's rule, also when the manifest comes straight from one side. <!-- test: packages/cli/tests/commands/check-staged-gate-cli.test.ts::refuses a merge that lost a firm requirement's implements link --> A link either side had removed, retargeted or deleted with its record is not warned about. <!-- test: packages/cli/tests/commands/check-staged-gate-cli.test.ts::says nothing of a link the merged branch retargeted --> A merged branch's removal of a firm requirement's link is still refused unless that branch reviewed it <!-- test: packages/cli/tests/commands/check-staged-gate-cli.test.ts::passes a merge of a branch that reviewed its own unlink --> or only promoted the requirement to firm after removing the link, and HEAD had not. <!-- test: packages/cli/tests/commands/check-staged-gate-cli.test.ts::asks no review of an unlink made while the requirement was not firm -->
