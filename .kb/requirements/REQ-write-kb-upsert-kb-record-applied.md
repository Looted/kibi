---
title: Writes are warned about badly shaped titles and bundled rules, never refused
status: open
firmness: default
origin:
  kind: agent
  recorded_at: '2026-12-31T21:52:43.991Z'
  approved_by: maintainer
  ref: Owner's decision on 2027-01-01 16:23:57Z (decision card "Approve the PR's 10 new Kibi rules as written?", chosen "Approve all 10")
rationale: A title or a bundle that reads badly is cheapest to fix while the writer still holds the context, and refusing the write would stop work over wording.
semantic_text: A write by kb_upsert or kb_record must be applied and warned about when a title is cut off or was shortened, a fact title names a key or a clause number, or a requirement may hold several rules.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: c48096032799395ec67c302154b75fe482f2b755e840bdb46ebd27037adb9321
semantic_inventory:
  - claim_key: CLAIM-389F9732CB732412
    claim_text: A write by kb_upsert or kb_record must be applied and warned about when a title is cut off or was shortened, a fact title names a key or a clause number, or a requirement may hold several rules
    role: normative
    status: modeled
    span:
      start: 0
      end: 193
    subjects:
      - kibi.write.quality_warnings
logic_claims:
  - CLAIM-389F9732CB732412
id: REQ-write-kb-upsert-kb-record-applied
type: req
required_evidence: tested
---
A write by kb_upsert or kb_record must be applied and warned about when a title is cut off or was shortened, a fact title names a key or a clause number, or a requirement may hold several rules.

## Context

A title or a bundle that reads badly is cheapest to fix while the writer still holds the context, and refusing the write would stop work over wording.
