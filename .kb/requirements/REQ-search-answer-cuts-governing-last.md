---
title: A kb_search answer cuts what merely relates before what governs
status: open
priority: must
firmness: firm
required_evidence: tested
tags:
  - search
  - answer
origin:
  kind: human
  ref: 'Statement approved as written on 2026-12-16: "Approve both, no switch". Statement: "A kb_search answer never cuts what governs before what merely relates. When an answer must shrink to fit its size budget, Kibi removes, in order: look-alike and superseded rows, observations, ADR excerpts, then each governing requirement''s tests, scenarios, exceptions and extra facts. Each governing requirement''s id, title, statement and recorded reason are removed last, and only when they alone exceed the budget. A reason longer than 1,200 characters is shown to that length with a marker naming the exact kb_query call that returns it whole. No size setting, host or model changes this order or lowers these limits."'
  approved_by: maintainer
  recorded_at: '2026-12-16T10:03:42.456Z'
semantic_text: 'A kb_search answer never cuts what governs before what merely relates. When an answer must shrink to fit its size budget, Kibi removes, in order: look-alike and superseded rows, observations, ADR excerpts, then each governing requirement''s tests, scenarios, exceptions and extra facts. Each governing requirement''s id, title, statement and recorded reason are removed last, and only when they alone exceed the budget. A reason longer than 1,200 characters is shown to that length with a marker naming the exact kb_query call that returns it whole. No size setting, host or model changes this order or lowers these limits.'
semantic_clauses:
  - A kb_search answer never cuts what governs before what merely relates.
  - 'When an answer must shrink to fit its size budget, Kibi removes, in order: look-alike and superseded rows, observations, ADR excerpts, then each governing requirement''s tests, scenarios, exceptions and extra facts.'
  - Each governing requirement's id, title, statement and recorded reason are removed last, and only when they alone exceed the budget.
  - A reason longer than 1,200 characters is shown to that length with a marker naming the exact kb_query call that returns it whole.
  - No size setting, host or model changes this order or lowers these limits.
rationale: A design review found that the kb_search answer dropped whole governing requirements, the least relevant first, before any look-alike row, observation or ADR excerpt, while agents often read only the first few thousand characters of a result, so what governed was the first thing lost.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: b7bb192b40a1aee0a31a3943297d1e4fd82ae2a2b83b5ce57ae775bfe53e8761
semantic_inventory:
  - claim_key: CLAIM-6773BE1EF49641FD
    claim_text: A kb_search answer never cuts what governs before what merely relates
    role: normative
    status: modeled
    span:
      start: 0
      end: 69
  - claim_key: CLAIM-29CCCF260A42BAF0
    claim_text: 'When an answer must shrink to fit its size budget, Kibi removes, in order: look-alike and superseded rows, observations, ADR excerpts, then each governing requirement''s tests, scenarios, exceptions and extra facts'
    role: condition
    status: modeled
    span:
      start: 71
      end: 284
  - claim_key: CLAIM-E9DDA277D98B0EAD
    claim_text: Each governing requirement's id, title, statement and recorded reason are removed last, and only when they alone exceed the budget
    role: normative
    status: modeled
    span:
      start: 286
      end: 416
  - claim_key: CLAIM-0EF091C77DD7C895
    claim_text: A reason longer than 1,200 characters is shown to that length with a marker naming the exact kb_query call that returns it whole
    role: descriptive
    status: modeled
    span:
      start: 418
      end: 546
  - claim_key: CLAIM-49E0591FC6D21C13
    claim_text: No size setting, host or model changes this order or lowers these limits
    role: descriptive
    status: modeled
    span:
      start: 548
      end: 620
logic_claims:
  - CLAIM-6773BE1EF49641FD
  - CLAIM-29CCCF260A42BAF0
  - CLAIM-E9DDA277D98B0EAD
  - CLAIM-0EF091C77DD7C895
  - CLAIM-49E0591FC6D21C13
id: REQ-search-answer-cuts-governing-last
type: req
---
A kb_search answer never cuts what governs before what merely relates. When an answer must shrink to fit its size budget, Kibi removes, in order: look-alike and superseded rows, observations, ADR excerpts, then each governing requirement's tests, scenarios, exceptions and extra facts. Each governing requirement's id, title, statement and recorded reason are removed last, and only when they alone exceed the budget. A reason longer than 1,200 characters is shown to that length with a marker naming the exact kb_query call that returns it whole. No size setting, host or model changes this order or lowers these limits.

## Context

A design review found that the kb_search answer dropped whole governing requirements, the least relevant first, before any look-alike row, observation or ADR excerpt, and that agents often read only the first few thousand characters of a result. The owner stated the order in which an answer shrinks. The limits are those of REQ-search-answer-reason-length (a reason shown whole up to 1,200 characters) and REQ-kibi-search-answer-limits.

## Source

> Statement approved as written on 2026-12-16: "Approve both, no switch". Statement: "A kb_search answer never cuts what governs before what merely relates. When an answer must shrink to fit its size budget, Kibi removes, in order: look-alike and superseded rows, observations, ADR excerpts, then each governing requirement's tests, scenarios, exceptions and extra facts. Each governing requirement's id, title, statement and recorded reason are removed last, and only when they alone exceed the budget. A reason longer than 1,200 characters is shown to that length with a marker naming the exact kb_query call that returns it whole. No size setting, host or model changes this order or lowers these limits."
