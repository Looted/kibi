---
title: A relationship into a quarantined source is not asserted and is counted once
status: open
priority: must
required_evidence: tested
tags:
  - sync
  - quarantine
  - relationships
firmness: default
origin:
  kind: human
  ref: 'Maintainer decision: approved the per-source quarantine design and requirement statements 1 to 5 as proposed, with exit 0 on quarantine, no fail flag, last-good entities kept, and the staged gate blocking every commit.'
  approved_by: maintainer
  recorded_at: '2026-12-14T11:14:58.596Z'
semantic_text: A relationship whose endpoint is declared by a quarantined source must not be asserted. The quarantine finding must count the relationships it blocks, and they must not also be reported as no-dangling-refs findings or as separate source-relationship-parity findings.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 56e3dd7c3dc4f8876fa8fad3de5e5f4cec9eadb9c9acb69e4172a9c946aea2f5
semantic_inventory:
  - claim_key: CLAIM-16404C3105D49056
    claim_text: A relationship whose endpoint is declared by a quarantined source must not be asserted
    role: normative
    status: modeled
    span:
      start: 0
      end: 86
  - claim_key: CLAIM-FFE44627622A38A1
    claim_text: The quarantine finding must count the relationships it blocks
    role: normative
    status: modeled
    span:
      start: 88
      end: 149
  - claim_key: CLAIM-D96425C01D2A33F9
    claim_text: they must not also be reported as no-dangling-refs findings or as separate source-relationship-parity findings
    role: normative
    status: modeled
    span:
      start: 155
      end: 265
logic_claims:
  - CLAIM-16404C3105D49056
  - CLAIM-FFE44627622A38A1
  - CLAIM-D96425C01D2A33F9
rationale: A relationship to an entity the store does not hold would be a dangling reference, and reporting it again beside the quarantine buries the one cause under many findings; the quarantine finding carries the count instead.
id: REQ-kibi-quarantine-relationships
type: req
---
A relationship whose endpoint is declared by a quarantined source must not be asserted. The quarantine finding must count the relationships it blocks, and they must not also be reported as no-dangling-refs findings or as separate source-relationship-parity findings.

## Context

A relationship to an entity the store does not hold would be a dangling reference, and reporting it again beside the quarantine buries the one cause under many findings; the quarantine finding carries the count instead.
