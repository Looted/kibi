---
title: 'Predicate: conditional_behavior(telemetry_event,any_telemetry_event,contain_only_summary_fields)'
status: active
tags:
  - lane:ontology
  - predicate:conditional-behavior
  - telemetry
  - privacy
fact_kind: predicate
predicate_name: conditional_behavior
predicate_args:
  - telemetry_event
  - any_telemetry_event
  - contain_only_summary_fields
canonical_key: conditional_behavior(telemetry_event,any_telemetry_event,contain_only_summary_fields)
polarity: assert
claim_key: CLAIM-CDA207AD43FB2C73
claim_text: Telemetry events shall contain only fixed operation names, statuses, durations, error categories, error class names, an event version, fixed struggle signals, package versions, the commit Kibi was built from, platform, a random install id and a hashed host session id
origin:
  kind: agent
  recorded_at: '2026-12-31T23:15:24.950Z'
id: FACT-PRED-telemetry-summary-fields-only-build-commit
type: fact
---
