---
"@getkibi/cli": patch
---

<!-- release: fix -->

**A firm-edit receipt the commit gate asks for a moved declaration is no longer refused.** When firm code moved to another file and its record was repointed, but the old file still declared a function or constant of the same name (a wrapper or an alias), the gate listed "formatDay in the old file (removed)" and `kibi review-firm-edit` (`kb_review_firm_edit`) refused that same review with "does not implement the requirement", so the commit stayed blocked. The review now records it as removed, as the gate judges it. The same held for a module-private helper recorded with a granularity reason that moved to another file: the gate listed its removal from the old file and the review refused it. Both reviews are now accepted. A review of a declaration that never implemented the requirement is still refused, and a coarse record that stays in its file is still bound to the whole file.

Technical summary: `reviewedCode` in `firm-edit-review.ts` enters its removed-declaration branch also when the workspace file still declares the name without implementing the requirement, provided a HEAD record linked that file and name to the requirement (`headRecordLinks` over `headKnowledge`) and HEAD's text declares it. A HEAD record with a `granularity_reason` that no current record links to this file and name any more (`linkingRecord` over the current manifest) is removed too, after the coarse branches, so a record kept in place keeps its whole-file hash.
