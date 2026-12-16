---
title: How a kb_search answer shrinks to its size budget
status: active
fact_kind: subject
subject_key: kibi.search_answer.trim
canonical_key: kibi.search_answer.trim
tags:
  - strict-modeling
  - lane:strict
  - fact:subject
text_ref: packages/cli/src/search-answer.ts
origin:
  kind: agent
  recorded_at: '2026-12-16T09:44:51.912Z'
id: FACT-SUBJ-kibi-search-answer-trim
type: fact
---
How the kb_search answer layer shrinks when it exceeds its 16 KB size budget: which parts it removes, in what order, and what it never removes before the rest. It covers the answer's own contents (governing requirements, their evidence, look-alike and superseded rows, observations and ADR excerpts), not the ranked cards of the result, which the shared result budget cuts (subject kibi.discovery.search) and not the limits on how much one requirement keeps (kibi.search.answer_limits).