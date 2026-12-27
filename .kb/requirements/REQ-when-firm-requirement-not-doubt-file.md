---
title: The firm-edit note states a file's history when its requirement is not in doubt
status: active
firmness: default
required_evidence: tested
origin:
  kind: agent
  ref: 'Piotr chose "Approve the six amended wordings" on the card "Count only default-branch code as older than a rule, with the six amended wordings?", 2026-12-27T17:41:18Z; the added words are the amended wording shown in the decisions file of 2026-12-26. It amends the maintainer decision of 2026-12-10: "Yes, cite the behaviour commit".'
  approved_by: Piotr
  recorded_at: '2026-12-10T09:12:15.000Z'
rationale: When a firm requirement does not match code that no commit has changed since it was recorded, an agent reading only the note can call the code drift, or read the record as a plan, and change the code to match it; the history of the edited lines shows the record is newer than the behaviour, so changing that behaviour is a question for the person.
semantic_text: When a firm requirement is not in doubt and the file being edited last changed in a commit before the requirement was recorded that is not missing from origin's default branch, with no later commit changing the file, the pre-edit firm-edit note must follow the requirement's statement with a line naming the commit that introduced the current behaviour of the edited symbol's lines (the file's when those lines are unknown), its subject and date and the date the requirement was recorded, stating that the code has not drifted from the record and that the agent must ask the person before changing that behaviour, and also naming the last commit that touched those lines when it is a different one.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 27212adf05b9f12b9e266821ea3d30988b62c1c1388298b6f1340a7e58bbd1c2
semantic_inventory:
  - claim_key: CLAIM-33707338DA8E0C1A
    claim_text: When a firm requirement is not in doubt and the file being edited last changed in a commit before the requirement was recorded that is not missing from origin's default branch, with no later commit changing the file, the pre-edit firm-edit note must follow the requirement's statement with a line naming the commit that introduced the current behaviour of the edited symbol's lines (the file's when those lines are unknown), its subject and date and the date the requirement was recorded, stating that the code has not drifted from the record and that the agent must ask the person before changing that behaviour, and also naming the last commit that touched those lines when it is a different one
    role: condition
    status: modeled
    span:
      start: 0
      end: 697
    subjects:
      - kibi.firm_edit_review
logic_claims:
  - CLAIM-33707338DA8E0C1A
id: REQ-when-firm-requirement-not-doubt-file
type: req
---
When a firm requirement is not in doubt and the file being edited last changed in a commit before the requirement was recorded that is not missing from origin's default branch, with no later commit changing the file, the pre-edit firm-edit note must follow the requirement's statement with a line naming the commit that introduced the current behaviour of the edited symbol's lines (the file's when those lines are unknown), its subject and date and the date the requirement was recorded, stating that the code has not drifted from the record and that the agent must ask the person before changing that behaviour, and also naming the last commit that touched those lines when it is a different one.

## Context

When a firm requirement does not match code that no commit has changed since it was recorded, an agent reading only the note can call the code drift, or read the record as a plan, and change the code to match it; the history of the edited lines shows the record is newer than the behaviour, so changing that behaviour is a question for the person.

## Why this changed

Only code on origin's default branch counts as older than a record: a rule recorded on an unmerged branch made every later edit of that branch's own code look contested. Before this change the wording rested on the maintainer's decision of 2026-12-10: "Yes, cite the behaviour commit".

## Source

> Piotr chose "Approve the six amended wordings" on the card "Count only default-branch code as older than a rule, with the six amended wordings?", 2026-12-27T17:41:18Z