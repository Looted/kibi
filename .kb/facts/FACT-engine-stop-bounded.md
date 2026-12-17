---
title: No engine stop outlives five seconds or blames another runtime directory for its orphan
status: active
fact_kind: property_value
subject_key: kibi.engine.stop
property_key: stop_unbounded_or_orphan_misattributed_cases
operator: eq
value_type: int
value_int: 0
origin:
  kind: agent
  recorded_at: '2026-12-17T01:55:32.236Z'
tags:
  - lane:strict
  - fact:property_value
text_ref: REQ-kibi-engine-stop-end-engine-stop
claim_key: CLAIM-F9A80CB6AFC347ED
claim_text: kibi engine stop must end with ENGINE_STOP_TIMEOUT within five seconds when the engine does not answer its stop request, and must not blame another runtime directory for the SWI-Prolog process a stopped engine leaves behind
id: FACT-engine-stop-bounded
type: fact
---
