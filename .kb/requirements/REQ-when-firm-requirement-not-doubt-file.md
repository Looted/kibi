---
title: The firm-edit note states a file's history when its requirement is not in doubt
status: active
firmness: default
required_evidence: tested
origin:
  kind: agent
  ref: 'Piotr chose "Approve the six amended wordings" on the card "Count only default-branch code as older than a rule, with the six amended wordings?", 2026-12-27T17:41:18Z; the added words are the amended wording shown in the decisions file of 2026-12-26. The rest of the statement was approved before: Piotr chose "Approve all, four hosts refuse too" on the card "Approve the nine rule wordings and the PR refusal on the four advise-only hosts?", 2026-12-26T06:43:18Z'
  recorded_at: '2026-12-25T13:41:42.733Z'
  approved_by: Piotr
rationale: When a firm requirement does not match code that no commit has changed since it was recorded, an agent reading only the note can call the code drift, or read the record as a plan, and change the code to match it; the history of the edited lines shows the record is newer than the behaviour, so changing that behaviour is a question for the person.
semantic_text: When a firm requirement is not in doubt and the file being edited last changed in a commit before the requirement was recorded that is not missing from origin's default branch, with no later commit changing the file, the pre-edit firm-edit note must follow the requirement's statement with a line naming the commit that introduced the current behaviour of the edited symbol's lines (the file's when those lines are unknown), its subject and date and the date the requirement was recorded, stating that the code has not drifted from the record, that only the person can say which holds, and that the agent goes on with the side it recommends as a recorded assumption and asks at the end, and also naming the last commit that touched those lines when it is a different one.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: d7f819a4929d00788f34fff056cf6ef5c7992bf0ea24afabdb66e573cc437a9d
semantic_inventory:
  - claim_key: CLAIM-A82A1ECE93967A55
    claim_text: When a firm requirement is not in doubt and the file being edited last changed in a commit before the requirement was recorded that is not missing from origin's default branch, with no later commit changing the file, the pre-edit firm-edit note must follow the requirement's statement with a line naming the commit that introduced the current behaviour of the edited symbol's lines (the file's when those lines are unknown), its subject and date and the date the requirement was recorded, stating that the code has not drifted from the record, that only the person can say which holds, and that the agent goes on with the side it recommends as a recorded assumption and asks at the end, and also naming the last commit that touched those lines when it is a different one
    role: condition
    status: modeled
    span:
      start: 0
      end: 770
    subjects:
      - kibi.firm_edit_review
logic_claims:
  - CLAIM-A82A1ECE93967A55
id: REQ-when-firm-requirement-not-doubt-file
type: req
semantic_clauses:
  - When a firm requirement is not in doubt and the file being edited last changed in a commit before the requirement was recorded that is not missing from origin's default branch, with no later commit changing the file, the pre-edit firm-edit note must follow the requirement's statement with a line naming the commit that introduced the current behaviour of the edited symbol's lines (the file's when those lines are unknown), its subject and date and the date the requirement was recorded, stating that the code has not drifted from the record, that only the person can say which holds, and that the agent goes on with the side it recommends as a recorded assumption and asks at the end, and also naming the last commit that touched those lines when it is a different one
---
When a firm requirement is not in doubt and the file being edited last changed in a commit before the requirement was recorded that is not missing from origin's default branch, with no later commit changing the file, the pre-edit firm-edit note must follow the requirement's statement with a line naming the commit that introduced the current behaviour of the edited symbol's lines (the file's when those lines are unknown), its subject and date and the date the requirement was recorded, stating that the code has not drifted from the record, that only the person can say which holds, and that the agent goes on with the side it recommends as a recorded assumption and asks at the end, and also naming the last commit that touched those lines when it is a different one.

## Context

When a firm requirement does not match code that no commit has changed since it was recorded, an agent reading only the note can call the code drift, or read the record as a plan, and change the code to match it; the history of the edited lines shows the record is newer than the behaviour, so changing that behaviour is a question for the person.

## Why this changed

Piotr approved that an agent goes ahead on a contested firm requirement as a recorded assumption and asks at the end, so the note no longer tells it to ask first.

Only code on origin's default branch counts as older than a record: a rule recorded on an unmerged branch made every later edit of that branch's own code look contested.

## Source

> Piotr chose "Approve the six amended wordings" on the card "Count only default-branch code as older than a rule, with the six amended wordings?", 2026-12-27T17:41:18Z