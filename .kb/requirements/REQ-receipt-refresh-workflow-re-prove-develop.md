---
title: The receipt-refresh workflow must re-prove develop's tests whose receipts expire within 48 hours…
status: open
firmness: default
origin:
  kind: agent
  recorded_at: '2026-12-09T13:51:36.878Z'
rationale: 'A proof receipt is current for seven days, so with no commit at all the proof gate turned red on develop and on every pull request and merge train when three receipts aged out. A daily job that re-proves receipts before they expire keeps develop green while the age limit and the gate stay exactly as strict. Source: the maintainer''s approval of a scheduled receipt refresh, 2026-12-09.'
semantic_text: The receipt-refresh workflow must re-prove develop's tests whose receipts expire within 48 hours and propose only their refreshed receipt files in a pull request, without relaxing the receipt age limit.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: a1fb0c0c1eae99f049c595d216754b768973823e40e8c54a22da7b03a1b5c2ef
semantic_inventory:
  - claim_key: CLAIM-5238AAA2F43C4D84
    claim_text: The receipt-refresh workflow must re-prove develop's tests whose receipts expire within 48 hours and propose only their refreshed receipt files in a pull request, without relaxing the receipt age limit
    role: normative
    status: modeled
    span:
      start: 0
      end: 201
    subjects:
      - kibi.ci.receipt_refresh
logic_claims:
  - CLAIM-5238AAA2F43C4D84
id: REQ-receipt-refresh-workflow-re-prove-develop
type: req
---
The receipt-refresh workflow must re-prove develop's tests whose receipts expire within 48 hours and propose only their refreshed receipt files in a pull request, without relaxing the receipt age limit.

## Context

A proof receipt is current for seven days, so with no commit at all the proof gate turned red on develop and on every pull request and merge train when three receipts aged out. A daily job that re-proves receipts before they expire keeps develop green while the age limit and the gate stay exactly as strict. Source: the maintainer's approval of a scheduled receipt refresh, 2026-12-09.
