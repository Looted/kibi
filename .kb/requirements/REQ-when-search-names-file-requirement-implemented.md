---
title: When a search names a file, a requirement implemented in that file and shown among the three leading cards must raise a low confidence label to weak, one shown first must raise a weak label to governing when the no-rule probability is below 0.5, and a file without such a link must never lower the label
status: open
firmness: firm
origin:
  kind: human
  approved_by: maintainer
  ref: 'Maintainer decision on the card "Build the changes the replays support?": "Build all three". Confirmed, 2026-12-31, on the card "Approve the new confidence-band rule wordings?": "Approve all five".'
  recorded_at: '2026-12-31T12:14:18.445Z'
rationale: A card linked to the code being edited governed 97 of 97 times in the replay, while the absence of links signalled no-rule only 16.7% of the time.
semantic_text: When a search names a file, a requirement implemented in that file and shown among the three leading cards must raise a low confidence label to weak, one shown first must raise a weak label to governing when the no-rule probability is below 0.5, and a file without such a link must never lower the label.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 326d2634a8699f23068f71d2d7bfde8560a55a8f20401116232e00bc17a93b4b
semantic_inventory:
  - claim_key: CLAIM-09FF794831A94E22
    claim_text: When a search names a file, a requirement implemented in that file
    role: condition
    status: modeled
    span:
      start: 0
      end: 66
    subjects:
      - kibi.search.confidence_label
  - claim_key: CLAIM-C88538EE48586191
    claim_text: shown among the three leading cards must raise a low confidence label to weak, one shown first must raise a weak label to governing when the no-rule probability is below 0.5
    role: normative
    status: modeled
    span:
      start: 71
      end: 244
    subjects:
      - kibi.search.confidence_label
  - claim_key: CLAIM-F49C46DFD0C5CE60
    claim_text: a file without such a link must never lower the label
    role: normative
    status: modeled
    span:
      start: 250
      end: 303
    subjects:
      - kibi.search.confidence_label
logic_claims:
  - CLAIM-09FF794831A94E22
  - CLAIM-C88538EE48586191
  - CLAIM-F49C46DFD0C5CE60
id: REQ-when-search-names-file-requirement-implemented
type: req
required_evidence: tested
approved_by: maintainer
---
When a search names a file, a requirement implemented in that file and shown among the three leading cards must raise a low confidence label to weak, one shown first must raise a weak label to governing when the no-rule probability is below 0.5, and a file without such a link must never lower the label.

## Context

A card linked to the code being edited governed 97 of 97 times in the replay, while the absence of links signalled no-rule only 16.7% of the time.

## Source

> Maintainer decision on the card "Build the changes the replays support?": "Build all three". Confirmed, 2026-12-31, on the card "Approve the new confidence-band rule wordings?": "Approve all five".
