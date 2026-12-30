---
"@getkibi/cli": patch
---

<!-- release: new -->
**The merge train can settle proof-receipt conflicts itself.** Set the merge train action's new `reprove-workflow` input to a workflow that re-proves a pull request's stale tests, and a pull request that conflicts only in the proof receipts of `.kb/tests` files gets the base branch merged in and re-proved instead of being ejected.

- A pull request that conflicts with the base branch only in proof receipts has the base merged into its branch keeping the base branch's receipts; after the check passes there, the branch is pushed, the workflow is dispatched with the inputs `pull` and `head`, and the pull request keeps its label <!-- test: scripts/tests/merge-train.test.ts::a conflict with the base only in receipts merges the base into the branch and has it re-proved -->.
- One that conflicts that way only with an earlier pull request in the train is not ejected and waits for the next train <!-- test: scripts/tests/merge-train.test.ts::a receipt conflict with an earlier pull request only waits for the next train -->.
- A conflict in any other content still ejects the pull request <!-- test: scripts/tests/merge-train.test.ts::a conflict outside the receipts still ejects -->.
- Without the input, a receipt conflict ejects as before <!-- test: scripts/tests/merge-train.test.ts::without a re-prove workflow a receipt conflict ejects as before -->.
