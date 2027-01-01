---
title: kb_search must keep a requirement whose source file is quarantined in its results, name the source and the remedy for that file, and never advise kibi sync for a quarantine it cannot lift
status: open
firmness: default
origin:
  kind: agent
  ref: 'Owner decision 2026-12-17: asked "Approve the 17 new requirements the bug-hunt fixes add?", answered "Approve all 17".'
  approved_by: maintainer
  recorded_at: '2026-12-17T08:10:03.010Z'
rationale: A quarantined requirement vanished from kb_search and the warning sent people to kibi sync, which leaves the quarantine in place.
semantic_text: kb_search must keep a requirement whose source file is quarantined in its results, name the source and the remedy for that file, and never advise kibi sync for a quarantine it cannot lift.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: f7639cce13f7b472ab75a9dcb0893bc6985378f82c18f313e6bf1a610cd3aed6
semantic_inventory:
  - claim_key: CLAIM-59119280B3D47B82
    claim_text: kb_search must keep a requirement whose source file is quarantined in its results, name the source and the remedy for that file, and never advise kibi sync for a quarantine it cannot lift
    role: normative
    status: modeled
    span:
      start: 0
      end: 187
    subjects:
      - kibi.search.quarantined_source
logic_claims:
  - CLAIM-59119280B3D47B82
id: REQ-kb-search-keep-requirement-whose-source
type: req
required_evidence: tested
---
kb_search must keep a requirement whose source file is quarantined in its results, name the source and the remedy for that file, and never advise kibi sync for a quarantine it cannot lift.

## Context

A quarantined requirement vanished from kb_search and the warning sent people to kibi sync, which leaves the quarantine in place.
