---
title: 'Predicate: conditional_behavior(telemetry_event,any_telemetry_event,carry_packed_kibi_build_commit_or_null)'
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
  - carry_packed_kibi_build_commit_or_null
canonical_key: conditional_behavior(telemetry_event,any_telemetry_event,carry_packed_kibi_build_commit_or_null)
polarity: assert
claim_key: CLAIM-7E3346AD602FE8C0
claim_text: A usage telemetry event must carry build_commit, the commit of the Kibi source the sending package was packed from, or null when the package was not packed from a Git checkout
origin:
  kind: agent
  recorded_at: '2026-12-31T23:20:17.212Z'
id: FACT-PRED-telemetry-build-commit
type: fact
---
