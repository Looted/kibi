---
title: kibi migrate marks inherited coarse symbol links and leaves planned ones alone
status: open
priority: should
required_evidence: tested
tags:
  - cli
  - migration
  - symbols
rationale: Without the mark, the staged check blocks the first commit that touches an inherited coarse link. A reason written on a planned link would outlive its promotion and excuse a later coarse link.
semantic_text: kibi migrate must set granularity_reason legacy-link on a traceability-linked symbol that has no granularity_reason and whose link the staged granularity check calls coarse. kibi migrate must not set a granularity_reason on a pending symbol.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 6927ec38d633929b4faa8e5945836bd583bbf5772029ccd1c8745807215e3765
semantic_inventory:
  - claim_key: CLAIM-7F29D9BF618A59A9
    claim_text: kibi migrate must set granularity_reason legacy-link on a traceability-linked symbol that has no granularity_reason and whose link the staged granularity check calls coarse
    role: normative
    status: modeled
    span:
      start: 0
      end: 172
  - claim_key: CLAIM-9EB2AE3E1A0DD75D
    claim_text: kibi migrate must not set a granularity_reason on a pending symbol
    role: normative
    status: modeled
    span:
      start: 174
      end: 240
logic_claims:
  - CLAIM-7F29D9BF618A59A9
  - CLAIM-9EB2AE3E1A0DD75D
origin:
  kind: agent
  recorded_at: '2026-12-30T12:16:55.085Z'
  approved_by: maintainer
  ref: 'Maintainer decision, 2026-12-30, choosing "Approve this rule" for the statement: "kibi migrate must set granularity_reason legacy-link on a traceability-linked symbol that has no granularity_reason and whose link the staged granularity check calls coarse. kibi migrate must not set a granularity_reason on a pending symbol."'
id: REQ-kibi-migrate-legacy-link-mark
type: req
semantic_clauses:
  - kibi migrate must set granularity_reason legacy-link on a traceability-linked symbol that has no granularity_reason and whose link the staged granularity check calls coarse.
  - kibi migrate must not set a granularity_reason on a pending symbol.
---
kibi migrate must set granularity_reason legacy-link on a traceability-linked symbol that has no granularity_reason and whose link the staged granularity check calls coarse. kibi migrate must not set a granularity_reason on a pending symbol.

## Context

Without the mark, the staged check blocks the first commit that touches an inherited coarse link. A reason written on a planned link would outlive its promotion and excuse a later coarse link.
