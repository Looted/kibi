---
title: 'Predicate: conditional_behavior(telemetry_event,kibi_telemetry_internal_unset_or_not_true,send_internal_false)'
status: active
fact_kind: predicate
predicate_name: conditional_behavior
predicate_args:
  - telemetry_event
  - kibi_telemetry_internal_unset_or_not_true
  - send_internal_false
polarity: assert
tags:
  - lane:ontology
  - predicate:conditional-behavior
  - telemetry
claim_key: CLAIM-E3C65D08A778B023
claim_text: A telemetry event shall carry internal false when KIBI_TELEMETRY_INTERNAL is unset or set to any other value
canonical_key: conditional_behavior(telemetry_event,kibi_telemetry_internal_unset_or_not_true,send_internal_false)
origin:
  kind: agent
  recorded_at: '2026-12-09T17:03:38.355Z'
id: FACT-PRED-telemetry-internal-false-otherwise
type: fact
---
A telemetry event shall carry internal false when KIBI_TELEMETRY_INTERNAL is unset or set to any other value. Grounds the second clause of REQ-kibi-telemetry-internal-marker as a conditional behavior of telemetry events.