---
title: The staged gate projection cache validity
status: active
fact_kind: property_value
subject_key: kibi.branch_store.projection_cache
property_key: staged_invalid_projection_cache_uses
operator: eq
value_type: int
value_int: 0
tags:
  - lane:strict
  - fact:property_value
  - check
  - staged
  - performance
claim_key: CLAIM-1F601B007EEF00FD
claim_text: The staged gate must use a cached projection snapshot only when it was written for the same SWI-Prolog, Kibi version, Prolog core and cache version and is present, readable, complete and matches its manifest, must write the cache files atomically, and must otherwise fall back to a full projection and rewrite the cache
text_ref: REQ-staged-gate-projection-cache-validity
origin:
  kind: agent
  recorded_at: '2026-12-18T16:59:21.702Z'
id: FACT-staged-gate-projection-cache-validity
type: fact
---
The grounded claim of REQ-staged-gate-projection-cache-validity: The staged gate must use a cached projection snapshot only when it was written for the same SWI-Prolog, Kibi version, Prolog core and cache version and is present, readable, complete and matches its manifest, must write the cache files atomically, and must otherwise fall back to a full projection and rewrite the cache.