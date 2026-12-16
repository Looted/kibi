---
title: Kibi Upsert Batch
status: active
text_ref: mcp://kibi/model-requirement
tags:
  - strict-modeling
  - confidence:0.80
  - confidence-band:medium
  - provenance:mcp-kibi-model-requirement
  - lane:strict
  - fact:subject
  - vocabulary:new-subject
fact_kind: subject
subject_key: kibi.upsert.batch
canonical_key: kibi.upsert.batch
claim_key: CLAIM-74B2469B4E1D2CA1
claim_text: kb_upsert with plannedFacts must write every fact and the payload, or write nothing when it refuses the batch.
origin:
  kind: agent
  recorded_at: '2026-12-16T13:32:41.128Z'
id: FACT-SUBJECT-590BE6776A03489D
type: fact
---
A kb_upsert batch: one kb_upsert call that carries plannedFacts (fact payloads written before the payload) and, optionally, removeRelationships, written as one atomic unit. It includes the facts, the payload entity and the removals of the call; it excludes kb_apply_plan's hash-bound plans and the separate calls an agent makes one after another.