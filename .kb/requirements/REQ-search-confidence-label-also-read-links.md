---
title: The search confidence label must also read the links of the files with uncommitted edits in the workspace
status: open
firmness: default
origin:
  kind: agent
  recorded_at: '2027-01-01T09:55:47.979Z'
  ref: 'Maintainer decision, 2027-01-01T16:07:56Z, on the question "Approve the four rule wordings for the search anchor and fusion fix?": "Approve all four".'
  approved_by: maintainer
rationale: Callers name the files they work on in few searches. In an offline replay, anchoring on files edited before the search too raised governing coverage by 4.6 to 7.5 points with no false governing answer, while adding files only read gave false ones. No session record of edits is shared by every host and by a call without one, so the uncommitted changes against HEAD stand for them.
semantic_text: The search confidence label must also read the links of the files with uncommitted edits in the workspace.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 82deff6352af0cea39541ba1f7416dea1a8c7736fc239e9cbdb8f754bc2ffd70
semantic_inventory:
  - claim_key: CLAIM-C891DFE37A57F858
    claim_text: The search confidence label must also read the links of the files with uncommitted edits in the workspace
    role: normative
    status: modeled
    span:
      start: 0
      end: 105
    subjects:
      - kibi.search.confidence_label
logic_claims:
  - CLAIM-C891DFE37A57F858
id: REQ-search-confidence-label-also-read-links
type: req
---
The search confidence label must also read the links of the files with uncommitted edits in the workspace.

## Context

Callers name the files they work on in few searches. In an offline replay, anchoring on files edited before the search too raised governing coverage by 4.6 to 7.5 points with no false governing answer, while adding files only read gave false ones. No session record of edits is shared by every host and by a call without one, so the uncommitted changes against HEAD stand for them.
