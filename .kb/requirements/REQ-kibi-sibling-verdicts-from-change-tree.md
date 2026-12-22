---
title: Sibling verdicts are read from the change's own tree
status: open
priority: must
firmness: default
required_evidence: tested
origin:
  kind: agent
  ref: Maintainer decision, 2026-12-19, approving this statement as worded.
  approved_by: maintainer
  recorded_at: '2026-12-19T13:42:07.273Z'
tags:
  - commit-gate
  - sibling-rules
rationale: 'A verdict read from the working tree or the base would judge the change by files it does not contain: a verdict the change adds would be missed, and one it moves or leaves stale would be judged as the base had it.'
semantic_text: The commit gate and the range check find sibling verdicts in the change's own tree, so a verdict the change adds, moves or leaves stale is judged as it leaves it.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 7f99de55d1f20e48490bbfeb379e70ca9c0a393b8a0772c53490f69efabe52b5
semantic_inventory:
  - claim_key: CLAIM-12407015E6516072
    claim_text: The commit gate and the range check find sibling verdicts in the change's own tree, so a verdict the change adds, moves or leaves stale is judged as it leaves it
    role: descriptive
    status: modeled
    span:
      start: 0
      end: 161
logic_claims:
  - CLAIM-12407015E6516072
id: REQ-kibi-sibling-verdicts-from-change-tree
type: req
---
The commit gate and the range check find sibling verdicts in the change's own tree, so a verdict the change adds, moves or leaves stale is judged as it leaves it.

## Context

The commit gate reads the verdict files of the staged index tree for a commit and of the head revision for a range, and judges them against the statements and code of that same tree. A moved symbol's old verdict files are looked up in the base tree, only to ask about the move when the change deletes them. The gate that asks for the verdicts is REQ-kibi-commit-gate-sibling-rules.
