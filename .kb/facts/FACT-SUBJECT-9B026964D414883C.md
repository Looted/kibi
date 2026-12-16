---
title: Kibi Supersede Hash Gate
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
subject_key: kibi.supersede.hash_gate
canonical_key: kibi.supersede.hash_gate
claim_key: CLAIM-C462C8D4EF38D8FF
claim_text: '`kibi supersede` must write nothing until the caller sends the hash of the plan it returned.'
origin:
  kind: agent
  recorded_at: '2026-12-16T15:07:58.922Z'
id: FACT-SUBJECT-9B026964D414883C
type: fact
---
The hash gate of kibi supersede: the planHash the first call returns and the approvedPlanHash the second call must send before anything is written. It includes every write the supersede makes (store, shards, manifest, authored documents); it excludes the read-only plan the first call returns.