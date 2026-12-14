---
id: REQ-kibi-proposition-complete-ingestion
title: Requirement ingestion is proposition-complete and source-bound
status: closed
created_at: 2026-08-10T00:00:00Z
updated_at: 2026-08-10T00:00:00Z
priority: must
tags: [requirements, semantic-inventory, ingestion, prolog, sync]
logic_claims:
  - CLAIM-7B8BE5762245E3D2
  - CLAIM-8F21AE06ED7D0517
  - CLAIM-A726E6BF7D36D2A3
  - CLAIM-B779C65EAA6C2BC9
  - CLAIM-F694202A3C339660
  - CLAIM-FAE31AA145393E12
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 277183b8cb59cf607bdb5f4c086e4e7b731c6964e445128dc84936e39ededb40
semantic_inventory:
  - claim_key: CLAIM-7B8BE5762245E3D2
    claim_text: Current requirement writes must reject any omitted assertive proposition
    role: normative
    status: modeled
    span:
      start: 0
      end: 72
  - claim_key: CLAIM-8F21AE06ED7D0517
    claim_text: Ledger entries must bind to the exact semantic source field, SHA-256 hash, and UTF-8 span
    role: normative
    status: modeled
    span:
      start: 74
      end: 163
  - claim_key: CLAIM-A726E6BF7D36D2A3
    claim_text: Duplicate claim keys or spans must be rejected
    role: normative
    status: modeled
    span:
      start: 165
      end: 211
  - claim_key: CLAIM-B779C65EAA6C2BC9
    claim_text: Ambiguity, ontology gaps, or missing interpretations remain explicit unresolved states rather than evidence of consistency
    role: descriptive
    status: modeled
    span:
      start: 213
      end: 335
  - claim_key: CLAIM-F694202A3C339660
    claim_text: Every modeled proposition must have exactly one logical grounding fact with the same claim key
    role: normative
    status: modeled
    span:
      start: 337
      end: 431
  - claim_key: CLAIM-FAE31AA145393E12
    claim_text: Markdown sync must baseline existing legacy requirements once, then enforce complete ledgers for new or semantically changed requirements by quarantining the requirement, not by refusing the whole sync
    role: normative
    status: modeled
    span:
      start: 433
      end: 634
links:
  - type: constrains
    target: FACT-kibi-ingestion-inventory-component
  - type: specified_by
    target: SCEN-kibi-proposition-complete-ingestion
  - type: requires_predicate
    target: FACT-INGESTION-REJECTS-OMISSION
  - type: requires_predicate
    target: FACT-INGESTION-SOURCE-BOUND
  - type: requires_predicate
    target: FACT-INGESTION-REJECTS-DUPLICATES
  - type: requires_predicate
    target: FACT-INGESTION-UNRESOLVED-NOT-CONSISTENT
  - type: requires_property
    target: FACT-INGESTION-ONE-GROUNDING
  - type: requires_predicate
    target: FACT-INGESTION-SYNC-MIGRATION
origin:
  kind: migration
  ref: 'kibi migrate v5->v6 Firmness relabelled to default until reviewed. Maintainer decision, 2026-11-03, approving the requirements audit fixes (exact bundled skill sets, the kibi-provable-code skill requirement, requirement body cleanup, firmness relabelling and neutral origin references): "Yes, do both suggested." Maintainer decision, 2026-11-05, approving the behavior splits of broad requirements in the KB gold-standard review (split batch 4): "ok" Maintainer decision, 2026-11-11, approving the entity context recovered from history in the KB gold-standard review (context batch 8): "Ok"'
  recorded_at: '2026-10-04T01:17:15.284Z'
semantic_text: Current requirement writes must reject any omitted assertive proposition. Ledger entries must bind to the exact semantic source field, SHA-256 hash, and UTF-8 span. Duplicate claim keys or spans must be rejected. Ambiguity, ontology gaps, or missing interpretations remain explicit unresolved states rather than evidence of consistency. Every modeled proposition must have exactly one logical grounding fact with the same claim key. Markdown sync must baseline existing legacy requirements once, then enforce complete ledgers for new or semantically changed requirements by quarantining the requirement, not by refusing the whole sync.
type: req
firmness: default
required_evidence: tested
---
Current requirement writes must reject any omitted assertive proposition. Ledger entries must bind to the exact semantic source field, SHA-256 hash, and UTF-8 span. Duplicate claim keys or spans must be rejected. Ambiguity, ontology gaps, or missing interpretations remain explicit unresolved states rather than evidence of consistency. Every modeled proposition must have exactly one logical grounding fact with the same claim key. Markdown sync must baseline existing legacy requirements once, then enforce complete ledgers for new or semantically changed requirements by quarantining the requirement, not by refusing the whole sync.

## Why
Neither audited project could prove that its prose was fully accounted for, and claims were flattened into sentence-shaped booleans. Rejecting omitted propositions, and binding every entry to its exact source span, keeps ambiguity or missing ontology from passing as consistency. Source: docs/requirement-compiler-roadmap.md, "Evidence baseline" and vector 2.

Sync enforces the complete ledger by quarantining the requirement that fails it (INVENTORY_INGESTION_FAILED): the rest of the KB compiles and publishes, and kibi check blocks until the requirement is fixed. Maintainer decision, 2026-12-14, approving the per-source quarantine design as proposed.
