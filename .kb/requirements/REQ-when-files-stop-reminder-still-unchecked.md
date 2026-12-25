---
title: The OpenClaw plugin must add an unanswered stop reminder to the session's next prompt while its files stay unchecked
status: open
firmness: default
origin:
  kind: agent
  ref: 'Maintainer approved the statement as worded on 2026-12-25: "Approved"'
  approved_by: maintainer
  recorded_at: '2026-12-25T01:45:50.644Z'
rationale: OpenClaw 2026.12.20 drops a revision request after a turn that had side effects, which is every turn that edited a file.
semantic_text: The OpenClaw plugin must add an unanswered stop reminder to the session's next prompt while its files stay unchecked.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 9d9cb2030fba752bdf8c22560002f9a84d75235de7758632885eded83017a061
semantic_inventory:
  - claim_key: CLAIM-0F3A0A692BE0C130
    claim_text: The OpenClaw plugin must add an unanswered stop reminder to the session's next prompt while its files stay unchecked
    role: normative
    status: modeled
    span:
      start: 0
      end: 116
    subjects:
      - kibi.openclaw.next_prompt_reminder
logic_claims:
  - CLAIM-0F3A0A692BE0C130
id: REQ-when-files-stop-reminder-still-unchecked
type: req
required_evidence: tested
---
The OpenClaw plugin must add an unanswered stop reminder to the session's next prompt while its files stay unchecked.

## Context

OpenClaw 2026.12.20 drops a revision request after a turn that had side effects, which is every turn that edited a file.
