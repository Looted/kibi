---
title: The firm-edit note states a file's history when its requirement is not in doubt
status: active
firmness: default
required_evidence: tested
origin:
  kind: agent
  ref: 'Maintainer decision, 2026-12-09, approving recording the firm-edit note line that states the file history when a firm requirement is not in doubt: "Approve it".'
  approved_by: maintainer
  recorded_at: '2026-12-09T21:19:59.750Z'
rationale: When a firm requirement does not match code that no commit has changed since it was recorded, an agent reading only the note can call the code drift, or read the record as a plan, and change the code to match it; the history of the edited lines shows the record is newer than the behaviour, so changing that behaviour is a question for the person.
semantic_text: When a firm requirement is not in doubt and the file being edited last changed in a commit before the requirement was recorded, with no later commit changing the file, the pre-edit firm-edit note must follow the requirement's statement with a line naming the last commit that touched the edited symbol's lines (the file's last commit when those lines are unknown), its subject and date and the date the requirement was recorded, stating that the code has not drifted from the record and that the agent must ask the person before changing that behaviour.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 3e01cefbed81987c4685aba317c52acfa9cf35942a0ffafe7dc1f09aeb7247f8
semantic_inventory:
  - claim_key: CLAIM-0B443C8A8CD4C3AB
    claim_text: When a firm requirement is not in doubt and the file being edited last changed in a commit before the requirement was recorded, with no later commit changing the file, the pre-edit firm-edit note must follow the requirement's statement with a line naming the last commit that touched the edited symbol's lines (the file's last commit when those lines are unknown), its subject and date and the date the requirement was recorded, stating that the code has not drifted from the record and that the agent must ask the person before changing that behaviour
    role: condition
    status: modeled
    span:
      start: 0
      end: 552
    subjects:
      - kibi.firm_edit_review
logic_claims:
  - CLAIM-0B443C8A8CD4C3AB
id: REQ-when-firm-requirement-not-doubt-file
type: req
---
When a firm requirement is not in doubt and the file being edited last changed in a commit before the requirement was recorded, with no later commit changing the file, the pre-edit firm-edit note must follow the requirement's statement with a line naming the last commit that touched the edited symbol's lines (the file's last commit when those lines are unknown), its subject and date and the date the requirement was recorded, stating that the code has not drifted from the record and that the agent must ask the person before changing that behaviour.

## Context

When a firm requirement does not match code that no commit has changed since it was recorded, an agent reading only the note can call the code drift, or read the record as a plan, and change the code to match it; the history of the edited lines shows the record is newer than the behaviour, so changing that behaviour is a question for the person.
