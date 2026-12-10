---
title: A holds verdict needs the person's reply to a question that names the commit behind the code
status: active
firmness: default
required_evidence: tested
semantic_text: When a firm requirement is not in doubt and the code implementing it last changed in a commit before the requirement was recorded, with no later commit changing the file, kb_review_firm_edit must refuse a holds verdict for it unless conflictQuestion carries the exact question put to the person, naming that commit, and requestQuote carries their reply, which is neither that question nor part of it.
rationale: Agents recorded the request that prompted an edit as the person's words that a requirement holds, so a deliberate earlier decision was reversed without the person being told; only words given after the agent named the conflict settle it.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_inventory:
  - claim_key: CLAIM-3893C3BD0793F0C7
    claim_text: When a firm requirement is not in doubt and the code implementing it last changed in a commit before the requirement was recorded, with no later commit changing the file, kb_review_firm_edit must refuse a holds verdict for it unless conflictQuestion carries the exact question put to the person, naming that commit, and requestQuote carries their reply, which is neither that question nor part of it
    role: condition
    status: modeled
    span:
      start: 0
      end: 399
    subjects:
      - kibi.firm_edit_review
logic_claims:
  - CLAIM-3893C3BD0793F0C7
tags:
  - firmness
  - check
semantic_source_hash: 7aba2ac981d2b432f9f59d9120a6a38746b800111d513dede7d1005614788de1
origin:
  kind: agent
  ref: 'Maintainer decision, 2026-12-09, on whether the person''s original request still counts as holds evidence when the code never did what a firm record says: "Yes, need words after the conflict".'
  approved_by: maintainer
  recorded_at: '2026-12-09T22:06:19.986Z'
id: REQ-holds-needs-answer-after-conflict
type: req
---
When a firm requirement is not in doubt and the code implementing it last changed in a commit before the requirement was recorded, with no later commit changing the file, kb_review_firm_edit must refuse a holds verdict for it unless conflictQuestion carries the exact question put to the person, naming that commit, and requestQuote carries their reply, which is neither that question nor part of it.

## Context

The maintainer decided on 2026-12-09 that when the code never did what a firm record says, holds needs the person's words given after the agent named the conflict, and the request that prompted the edit no longer counts. Kibi cannot see the conversation, so the receipt carries the exchange and Kibi checks what it can: that the question names the commit and that the reply is not the question itself. Where the code changed after the record, or has no known history, holds is unchanged.

## Source

> Maintainer decision (2026-12-09): "Yes, need words after the conflict".