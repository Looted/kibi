---
title: The firm-edit note states a file's history when its requirement is not in doubt
status: active
firmness: default
required_evidence: tested
origin:
  kind: agent
  ref: 'Maintainer decision, 2026-12-10, on whether the history line should cite the commit that introduced the code''s current behaviour rather than the last commit on the edited lines: "Yes, cite the behaviour commit".'
  approved_by: maintainer
  recorded_at: '2026-12-10T09:12:15.000Z'
rationale: When a firm requirement does not match code that no commit has changed since it was recorded, an agent reading only the note can call the code drift, or read the record as a plan, and change the code to match it; the history of the edited lines shows the record is newer than the behaviour, so changing that behaviour is a question for the person.
semantic_text: When a firm requirement is not in doubt and the file being edited last changed in a commit before the requirement was recorded, with no later commit changing the file, the pre-edit firm-edit note must follow the requirement's statement with a line naming the commit that introduced the current behaviour of the edited symbol's lines (the file's when those lines are unknown), its subject and date and the date the requirement was recorded, stating that the code has not drifted from the record and that the agent must ask the person before changing that behaviour, and also naming the last commit that touched those lines when it is a different one.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: d75c7171ce18e02b19b66e5c15b3b82cd49ab51b3c8ec918054ed5bde0c8be95
semantic_inventory:
  - claim_key: CLAIM-205FD752E4126BB1
    claim_text: When a firm requirement is not in doubt and the file being edited last changed in a commit before the requirement was recorded, with no later commit changing the file, the pre-edit firm-edit note must follow the requirement's statement with a line naming the commit that introduced the current behaviour of the edited symbol's lines (the file's when those lines are unknown), its subject and date and the date the requirement was recorded, stating that the code has not drifted from the record and that the agent must ask the person before changing that behaviour, and also naming the last commit that touched those lines when it is a different one
    role: condition
    status: modeled
    span:
      start: 0
      end: 648
    subjects:
      - kibi.firm_edit_review
logic_claims:
  - CLAIM-205FD752E4126BB1
id: REQ-when-firm-requirement-not-doubt-file
type: req
---
When a firm requirement is not in doubt and the file being edited last changed in a commit before the requirement was recorded, with no later commit changing the file, the pre-edit firm-edit note must follow the requirement's statement with a line naming the last commit that touched the edited symbol's lines (the file's last commit when those lines are unknown), its subject and date and the date the requirement was recorded, stating that the code has not drifted from the record and that the agent must ask the person before changing that behaviour.

## Context

When a firm requirement does not match code that no commit has changed since it was recorded, an agent reading only the note can call the code drift, or read the record as a plan, and change the code to match it; the history of the edited lines shows the record is newer than the behaviour, so changing that behaviour is a question for the person.

## Source

> Maintainer decision, 2026-12-10, on whether the history line should cite the commit that introduced the code's current behaviour rather than the last commit on the edited lines: "Yes, cite the behaviour commit".
