---
title: No command waits past five seconds on an engine that does not answer its handshake
status: active
fact_kind: property_value
subject_key: kibi.engine.unresponsive
property_key: unreported_unresponsive_engine_cases
operator: eq
value_type: int
value_int: 0
claim_key: CLAIM-FD4ED6CE1A3E2621
claim_text: A Kibi command must end with ENGINE_UNRESPONSIVE, naming the engine pid and kibi engine stop, when the engine it connected to does not answer the handshake within five seconds
text_ref: REQ-kibi-command-talks-engine-end-engine
tags:
  - lane:strict
  - fact:property_value
origin:
  kind: agent
  recorded_at: '2026-12-18T14:00:40.666Z'
id: FACT-engine-unresponsive-reported
type: fact
---
