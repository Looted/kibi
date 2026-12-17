---
title: kb_record lists what a duplicate statement carries that the current requirement does not record
status: open
priority: must
firmness: firm
required_evidence: tested
tags:
  - capture
  - agent-writes
origin:
  kind: human
  ref: 'Owner-approved change relayed on 2026-12-13, after the approval of the four statements: "When kb_record is given a statement that matches the statement of a current requirement and the call carries something that requirement does not record (a human saidBy or quote, another reason, code or a test not linked to it), it must still write nothing, and its result must list each such difference as not recorded, with a next action that records it or a question to the person for a firm change."'
  approved_by: maintainer
  recorded_at: '2026-12-13T17:53:00.000Z'
rationale: A duplicate result that only said it was already recorded let an agent take a person's quote, a reason, code links or a test as recorded when none were.
semantic_text: When kb_record is given a statement that matches the statement of a current requirement and the call carries something that requirement does not record (a human saidBy or quote, another reason, code or a test not linked to it), it must still write nothing, and its result must list each such difference as not recorded, with a next action that records it or a question to the person for a firm change.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: fddf16b7029f18989f127349a263daaf0295fc192c8db3860cc6a7cb8db6a2bf
semantic_inventory:
  - claim_key: CLAIM-299751392A4CFD1E
    claim_text: When kb_record is given a statement that matches the statement of a current requirement
    role: condition
    status: modeled
    span:
      start: 0
      end: 87
  - claim_key: CLAIM-ED2CA9153147DF61
    claim_text: the call carries something that requirement does not record (a human saidBy or quote, another reason, code or a test not linked to it), it must still write nothing
    role: normative
    status: modeled
    span:
      start: 92
      end: 255
  - claim_key: CLAIM-8CCE1EB9A476450E
    claim_text: its result must list each such difference as not recorded, with a next action that records it or a question to the person for a firm change
    role: normative
    status: modeled
    span:
      start: 261
      end: 400
logic_claims:
  - CLAIM-299751392A4CFD1E
  - CLAIM-ED2CA9153147DF61
  - CLAIM-8CCE1EB9A476450E
id: REQ-kb-record-duplicate-lists-differences
type: req
---
When kb_record is given a statement that matches the statement of a current requirement and the call carries something that requirement does not record (a human saidBy or quote, another reason, code or a test not linked to it), it must still write nothing, and its result must list each such difference as not recorded, with a next action that records it or a question to the person for a firm change.

## Context

A duplicate result that only said it was already recorded let an agent take a person's quote, a reason, code links or a test as recorded when none were.

## Source

> When kb_record is given a statement that matches the statement of a current requirement and the call carries something that requirement does not record (a human saidBy or quote, another reason, code or a test not linked to it), it must still write nothing, and its result must list each such difference as not recorded, with a next action that records it or a question to the person for a firm change.

Owner-approved code change, 2026-12-13, relayed by the coordinator.
