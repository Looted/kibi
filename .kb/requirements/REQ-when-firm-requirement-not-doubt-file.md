---
title: The firm-edit note states a file's history when its requirement is not in doubt
status: active
firmness: default
required_evidence: tested
origin:
  kind: agent
  ref: Follows from the statement Piotr approved on "Approve both as worded", 2026-12-25T11:59:17Z (card "Approve the assumption rule with the PR-opening gate, and the REQ-firm-requirement-contradicted change?"), recorded as REQ-assumption-on-contested-firm-requirement.
  recorded_at: '2026-12-25T13:41:42.733Z'
rationale: When a firm requirement does not match code that no commit has changed since it was recorded, an agent reading only the note can call the code drift, or read the record as a plan, and change the code to match it; the history of the edited lines shows the record is newer than the behaviour, so changing that behaviour is a question for the person.
semantic_text: When a firm requirement is not in doubt and the file being edited last changed in a commit before the requirement was recorded, with no later commit changing the file, the pre-edit firm-edit note must follow the requirement's statement with a line naming the commit that introduced the current behaviour of the edited symbol's lines (the file's when those lines are unknown), its subject and date and the date the requirement was recorded, stating that the code has not drifted from the record, that only the person can say which holds, and that the agent goes on with the side it recommends as a recorded assumption and asks at the end, and also naming the last commit that touched those lines when it is a different one.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 4665cb3748bdaf69c489865ca16381882846a66d8d941097e708eee1fe89d3f6
semantic_inventory:
  - claim_key: CLAIM-A3808579C2194DC9
    claim_text: When a firm requirement is not in doubt and the file being edited last changed in a commit before the requirement was recorded, with no later commit changing the file, the pre-edit firm-edit note must follow the requirement's statement with a line naming the commit that introduced the current behaviour of the edited symbol's lines (the file's when those lines are unknown), its subject and date and the date the requirement was recorded, stating that the code has not drifted from the record, that only the person can say which holds, and that the agent goes on with the side it recommends as a recorded assumption and asks at the end, and also naming the last commit that touched those lines when it is a different one
    role: condition
    status: modeled
    span:
      start: 0
      end: 721
    subjects:
      - kibi.firm_edit_review
logic_claims:
  - CLAIM-A3808579C2194DC9
id: REQ-when-firm-requirement-not-doubt-file
type: req
---
When a firm requirement is not in doubt and the file being edited last changed in a commit before the requirement was recorded, with no later commit changing the file, the pre-edit firm-edit note must follow the requirement's statement with a line naming the commit that introduced the current behaviour of the edited symbol's lines (the file's when those lines are unknown), its subject and date and the date the requirement was recorded, stating that the code has not drifted from the record, that only the person can say which holds, and that the agent goes on with the side it recommends as a recorded assumption and asks at the end, and also naming the last commit that touched those lines when it is a different one.

## Context

When a firm requirement does not match code that no commit has changed since it was recorded, an agent reading only the note can call the code drift, or read the record as a plan, and change the code to match it; the history of the edited lines shows the record is newer than the behaviour, so changing that behaviour is a question for the person.

## Source

> Maintainer decision, 2026-12-10, on whether the history line should cite the commit that introduced the code's current behaviour rather than the last commit on the edited lines: "Yes, cite the behaviour commit".

## Why this changed

Piotr approved that an agent goes ahead on a contested firm requirement as a recorded assumption and asks at the end, so the note no longer tells it to ask first.