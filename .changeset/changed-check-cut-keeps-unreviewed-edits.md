---
"@getkibi/cli": patch
"@getkibi/runtime": patch
---

<!-- release: fix -->

**A cut `kb_check` result with `changed: true` keeps the findings its review plan answers.** When the result was cut to its size budget, the plan listed the reviews to write but the blocking `firm_edit_unreviewed` findings, the only place that shows the requirement's statement and its version, could be left out behind other blocking findings, and paging did not reach them. With a plan in the result, those findings now come first in their list.

Technical summary: `fitChangedCheckToBudget` orders `firm_edit_unreviewed` ahead of the other blocking entries of `diagnostics` and `qualityDiagnostics` when `firmEditReviewPlan` is present.
