---
"@getkibi/cli": minor
"@getkibi/runtime": patch
---

<!-- release: new -->

**One ready review input for every unreviewed firm edit.** `kb_check` with `changed: true` (and `kibi check --staged --format json`) now carries a top-level `firmEditReviewPlan`: a single `kb_review_firm_edit` input covering every firm edit no review covers, with `note` and `statementVersion` left blank for you to fill after reading the code against the statement. A requirement whose review recorded that the change breaks the rule is never in it, so a recorded `changes` verdict cannot be overwritten by a `keeps`, and a cut result keeps it whole.

Technical summary: `firmEditReviewPlan` in `firm-edit-gate.ts` merges the `reviewInput` of the `firm_edit_unreviewed` findings (and sets `staged: true` when any needs the staged code); `printStagedResult` prints it and `changedCheckContent` passes it through `fitChangedCheckToBudget`, which counts it in the base it never cuts.
