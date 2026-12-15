---
title: kibi hooks install sets an unset merge.kibi.driver when .gitattributes routes the manifests to merge=kibi
status: open
priority: must
firmness: firm
required_evidence: tested
tags:
  - hooks
  - git
origin:
  kind: human
  ref: Owner's approval on 2026-12-14 of the statement "When .gitattributes routes Kibi manifests to merge=kibi and merge.kibi.driver is unset, kibi hooks install must set it to the project-local kibi merge-driver command."
  approved_by: maintainer
  recorded_at: '2026-12-14T14:57:53.000Z'
semantic_text: When .gitattributes routes Kibi manifests to merge=kibi and merge.kibi.driver is unset, kibi hooks install must set it to the project-local kibi merge-driver command.
semantic_clauses:
  - When .gitattributes routes Kibi manifests to merge=kibi and merge.kibi.driver is unset, kibi hooks install must set it to the project-local kibi merge-driver command
rationale: A fresh clone has the checked-in .gitattributes routing .kb/symbols.yaml to merge=kibi but not the merge.kibi.driver setting Git keeps outside the repository's files, so parallel branch merges of the manifests fell back to line conflicts until someone ran git config by hand. Reason as the change states it (.changeset/hooks-install-sets-merge-driver.md).
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 2b834598a7bc7b37de1889995808a784ef196c0e9a82e924f550fe2615f6fa63
semantic_inventory:
  - claim_key: CLAIM-78E01C124B64322F
    claim_text: When .gitattributes routes Kibi manifests to merge=kibi and merge.kibi.driver is unset, kibi hooks install must set it to the project-local kibi merge-driver command
    role: condition
    status: modeled
    span:
      start: 0
      end: 165
logic_claims:
  - CLAIM-78E01C124B64322F
id: REQ-hooks-install-sets-merge-driver
type: req
---
When .gitattributes routes Kibi manifests to merge=kibi and merge.kibi.driver is unset, kibi hooks install must set it to the project-local kibi merge-driver command.

## Context

A fresh clone has the checked-in .gitattributes routing .kb/symbols.yaml to merge=kibi but not the merge.kibi.driver setting Git keeps outside the repository's files, so parallel branch merges of the manifests fell back to line conflicts until someone ran git config by hand. Reason as the change states it (.changeset/hooks-install-sets-merge-driver.md).

## Source

> Owner's approval on 2026-12-14 of the statement "When .gitattributes routes Kibi manifests to merge=kibi and merge.kibi.driver is unset, kibi hooks install must set it to the project-local kibi merge-driver command."
