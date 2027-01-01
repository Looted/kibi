---
title: The firm-edit gate and kb_review_firm_edit must read a value and a type of one name in a file as one symbol spanning both declarations
status: open
firmness: default
origin:
  kind: agent
  approved_by: maintainer
  ref: A firm-edit review of a value-and-type pair never cleared the gate, 2026-12-18; maintainer approved the statement as written
  recorded_at: '2026-12-18T14:02:19.961Z'
rationale: A review of the zod-style pair recorded the type declaration while the gate hashed the value, so no receipt cleared the gate; deleting the type was not seen, and a plain comment in the value asked for a review.
semantic_text: The firm-edit gate and kb_review_firm_edit must read a value and a type of one name in a file as one symbol spanning both declarations.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 680522b96ef0980fcc6b838e28b0f4304170e44c3ad4d32f4d49297e6a6f9712
semantic_inventory:
  - claim_key: CLAIM-A4BCD5D5DB3D83E0
    claim_text: The firm-edit gate and kb_review_firm_edit must read a value and a type of one name in a file as one symbol spanning both declarations
    role: normative
    status: modeled
    span:
      start: 0
      end: 134
    subjects:
      - kibi.firm_edit.value_type_pair
logic_claims:
  - CLAIM-A4BCD5D5DB3D83E0
id: REQ-firm-edit-gate-kb-review-firm
type: req
required_evidence: tested
---
The firm-edit gate and kb_review_firm_edit must read a value and a type of one name in a file as one symbol spanning both declarations.

## Context

A review of the zod-style pair recorded the type declaration while the gate hashed the value, so no receipt cleared the gate; deleting the type was not seen, and a plain comment in the value asked for a review. With one symbol spanning both, a review clears an edit of either half, deleting either half is an edit of the symbol, and a plain comment in either half is no edit.

## Source

> A firm-edit review of a value-and-type pair never cleared the gate, 2026-12-18; maintainer approved the statement as written
