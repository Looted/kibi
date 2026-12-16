---
"@getkibi/cli": patch
---

<!-- release: fix -->

**A firm-edit receipt the commit gate asks for a moved declaration is no longer refused.** When firm code moved to another file and its record was repointed, but the old file still declared a function or constant of the same name (a wrapper or an alias), the gate listed "formatDay in the old file (removed)" and `kibi review-firm-edit` (`kb_review_firm_edit`) refused that same review with "does not implement the requirement", so the commit stayed blocked. The review now records it as removed, as the gate judges it. A review of a declaration that never implemented the requirement is still refused.

Technical summary: `reviewedCode` in `firm-edit-review.ts` enters its removed-declaration branch also when the workspace file still declares the name without implementing the requirement, provided a HEAD record linked that file and name to the requirement (`headRecordLinks` over `headKnowledge`) and HEAD's text declares it.
