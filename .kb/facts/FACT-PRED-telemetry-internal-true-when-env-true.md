---
title: 'Predicate: conditional_behavior(telemetry_event,kibi_telemetry_internal_set_to_true_value,send_internal_true)'
status: active
fact_kind: predicate
predicate_name: conditional_behavior
predicate_args:
  - telemetry_event
  - kibi_telemetry_internal_set_to_true_value
  - send_internal_true
polarity: assert
tags:
  - lane:ontology
  - predicate:conditional-behavior
  - telemetry
claim_key: CLAIM-4317E9D1986AE657
claim_text: A telemetry event shall carry internal true when KIBI_TELEMETRY_INTERNAL is set to a true value
canonical_key: conditional_behavior(telemetry_event,kibi_telemetry_internal_set_to_true_value,send_internal_true)
origin:
  kind: agent
  recorded_at: '2026-12-09T17:03:36.784Z'
id: FACT-PRED-telemetry-internal-true-when-env-true
type: fact
---
A telemetry event shall carry internal true when KIBI_TELEMETRY_INTERNAL is set to a true value. Grounds the first clause of REQ-kibi-telemetry-internal-marker as a conditional behavior of telemetry events.