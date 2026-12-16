---
title: Kibi Supersede Links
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
subject_key: kibi.supersede.links
canonical_key: kibi.supersede.links
claim_key: CLAIM-C67618238A7342F7
claim_text: An applied supersede plan must leave no link from a symbol, scenario or test to the superseded requirement, except a link the input names as kept.
origin:
  kind: agent
  recorded_at: '2026-12-16T15:08:13.915Z'
id: FACT-SUBJECT-842980F497B5947B
type: fact
---
The links to a superseded requirement after kibi supersede applies a plan: the implements, validates, guards, specified_by and verified_by edges from symbols, scenarios and tests in the store, the relationship shards, the symbol manifest and the authored documents. It includes a link the plan names in keep; it excludes the supersedes link from the new requirement and proof receipts, which are history.