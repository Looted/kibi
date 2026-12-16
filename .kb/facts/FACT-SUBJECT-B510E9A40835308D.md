---
title: Kibi Supersede Apply
status: active
text_ref: mcp://kibi/model-requirement
tags:
  - strict-modeling
  - confidence:0.80
  - confidence-band:medium
  - provenance:mcp-kibi-model-requirement
  - lane:strict
  - fact:subject
fact_kind: subject
subject_key: kibi.supersede.apply
canonical_key: kibi.supersede.apply
claim_key: CLAIM-A44485E1C4BA973F
claim_text: '`kibi supersede` must apply every write of a plan or none of them.'
origin:
  kind: agent
  recorded_at: '2026-12-16T15:08:29.580Z'
id: FACT-SUBJECT-B510E9A40835308D
type: fact
---
The application of a supersede plan: the new requirement, the closed old one, the moved links, the rewritten shards, manifest and documents, and the store commit. It includes the rollback of a write that fails part way and of a store commit the engine refuses; it excludes the plan the first call returns.