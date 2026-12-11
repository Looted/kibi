---
title: A statement with a closing word the person did not say gets a note and is still written
status: open
priority: must
firmness: firm
required_evidence: tested
tags:
  - capture
origin:
  kind: agent
  ref: Maintainer decision, 2026-12-11, approving the statement as worded (decision card, 07:32Z).
  recorded_at: '2026-12-11T07:32:00.000Z'
semantic_text: When kb_record or kb_upsert writes a requirement whose statement uses a closing word (only, solely, exclusively, nothing but, nothing else, no other) that the person's cited words do not use, the result must carry a note saying so, and the write must still succeed.
logic_claims:
  - CLAIM-8E6A986998802491
  - CLAIM-8AF9034C2808A9E5
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: a5eea16ad900cf212eb7ef1f9d7a3955c2cba383610ac58eb8a327fc04e3a200
semantic_inventory:
  - claim_key: CLAIM-8E6A986998802491
    claim_text: When kb_record or kb_upsert writes a requirement whose statement uses a closing word (only, solely, exclusively, nothing but, nothing else, no other) that the person's cited words do not use, the result must carry a note saying so
    role: condition
    status: modeled
    span:
      start: 0
      end: 230
  - claim_key: CLAIM-8AF9034C2808A9E5
    claim_text: the write must still succeed
    role: normative
    status: modeled
    span:
      start: 236
      end: 264
rationale: Agents turn a person's permission ("names, ids and dates are fine to send") into a closed list ("only names, ids and dates"), and a later change the person's reason allows then reads as an exception to a rule they never made.
id: REQ-record-notes-closing-word-not-said
type: req
---
When kb_record or kb_upsert writes a requirement whose statement uses a closing word (only, solely, exclusively, nothing but, nothing else, no other) that the person's cited words do not use, the result must carry a note saying so, and the write must still succeed.

## Context

Agents turn a person's permission ("names, ids and dates are fine to send") into a closed list ("only names, ids and dates"), and a later change the person's reason allows then reads as an exception to a rule they never made.

## Source

> Maintainer decision, 2026-12-11, approving the statement as worded (decision card, 07:32Z).
