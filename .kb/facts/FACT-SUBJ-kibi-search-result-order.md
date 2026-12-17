---
title: The order of a kb_search result
status: active
fact_kind: subject
subject_key: kibi.search_result.order
canonical_key: kibi.search_result.order
tags:
  - strict-modeling
  - lane:strict
  - fact:subject
text_ref: packages/cli/src/public/operations/discovery-executors.ts
origin:
  kind: agent
  recorded_at: '2026-12-16T09:44:54.799Z'
id: FACT-SUBJ-kibi-search-result-order
type: fact
---
The order of what a kb_search result holds: which part of the result data comes first (the answer layer, then the ranked cards, then the query analysis), how a governing requirement's entry opens inside the answer, and which flag says what (the answer's truncated flag for a governing cut, the result's own truncated flag for more ranked rows). It is about the order and the flags of a result, not about what the answer contains (kibi.discovery.search) or how it shrinks (kibi.search_answer.trim).