---
title: A telemetry event from a run without KIBI_TELEMETRY_INTERNAL would not carry internal false
status: active
fact_kind: predicate
predicate_name: conditional_behavior
predicate_args:
  - telemetry_event
  - kibi_telemetry_internal_unset_or_not_true
  - send_internal_false
polarity: deny
tags:
  - negative-path
  - telemetry
canonical_key: conditional_behavior(telemetry_event,kibi_telemetry_internal_unset_or_not_true,send_internal_false)
origin:
  kind: agent
  recorded_at: '2026-12-09T17:03:39.837Z'
id: FACT-NEG-telemetry-internal-marker-unset-sent-internal
type: fact
---
Denies that a telemetry event for a run with KIBI_TELEMETRY_INTERNAL unset or not a true value carries internal false, as if an ordinary run could be sent without the marker or marked internal. The negative scenario for REQ-kibi-telemetry-internal-marker assumes it and expects Kibi to reject it.