---
title: A telemetry event from a run with KIBI_TELEMETRY_INTERNAL set to a true value would not carry internal true
status: active
fact_kind: predicate
predicate_name: conditional_behavior
predicate_args:
  - telemetry_event
  - kibi_telemetry_internal_set_to_true_value
  - send_internal_true
canonical_key: conditional_behavior(telemetry_event,kibi_telemetry_internal_set_to_true_value,send_internal_true)
polarity: deny
tags:
  - negative-path
  - telemetry
origin:
  kind: agent
  recorded_at: '2026-12-09T17:07:18.308Z'
id: FACT-NEG-telemetry-internal-marker-true-value-sent-unmarked
type: fact
---
Denies that a telemetry event for a run with KIBI_TELEMETRY_INTERNAL set to a true value carries internal true, as if an internal run were counted as ordinary usage. The negative scenario for REQ-kibi-telemetry-internal-marker assumes it and expects Kibi to reject it.