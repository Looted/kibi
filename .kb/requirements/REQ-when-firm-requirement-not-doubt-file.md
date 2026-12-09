---
title: The firm-edit note states a file's history when its requirement is not in doubt
status: active
firmness: default
required_evidence: tested
origin:
  kind: agent
  ref: 'Maintainer decision, 2026-12-09, approving recording the firm-edit note line that states the file history when a firm requirement is not in doubt: "Approve it".'
  approved_by: maintainer
  recorded_at: '2026-12-09T19:28:55.207Z'
rationale: When a firm requirement does not match code that no commit has changed since it was recorded, an agent reading only the note can call the code drift and change it to match the record; the file's history shows the record is newer than the code, so the mismatch is a question for the person.
semantic_text: When a firm requirement is not in doubt and the file being edited last changed in a commit before the requirement was recorded, with no later commit changing it, the pre-edit firm-edit note must follow the requirement's statement with a line naming that commit, its subject and date and the date the requirement was recorded, stating that the code has not drifted from the record.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 0262c8a2955e72eef876d4935731db301744b92ded9d9e2b77105d57fc64632f
semantic_inventory:
  - claim_key: CLAIM-63D48D21A8BCEB2E
    claim_text: When a firm requirement is not in doubt and the file being edited last changed in a commit before the requirement was recorded, with no later commit changing it, the pre-edit firm-edit note must follow the requirement's statement with a line naming that commit, its subject and date and the date the requirement was recorded, stating that the code has not drifted from the record
    role: condition
    status: modeled
    span:
      start: 0
      end: 379
    subjects:
      - kibi.firm_edit_review
logic_claims:
  - CLAIM-63D48D21A8BCEB2E
id: REQ-when-firm-requirement-not-doubt-file
type: req
---
When a firm requirement is not in doubt and the file being edited last changed in a commit before the requirement was recorded, with no later commit changing it, the pre-edit firm-edit note must follow the requirement's statement with a line naming that commit, its subject and date and the date the requirement was recorded, stating that the code has not drifted from the record.

## Context

When a firm requirement does not match code that no commit has changed since it was recorded, an agent reading only the note can call the code drift and change it to match the record; the file's history shows the record is newer than the code, so the mismatch is a question for the person.
