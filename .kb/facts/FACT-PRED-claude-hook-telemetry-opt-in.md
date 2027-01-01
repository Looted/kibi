---
title: 'Predicate: not conditional_behavior(kibi_claude_adapter,diagnostic_mode_not_enabled,append_hook_usage_records)'
status: active
fact_kind: predicate
predicate_name: conditional_behavior
predicate_args:
  - kibi_claude_adapter
  - diagnostic_mode_not_enabled
  - append_hook_usage_records
canonical_key: conditional_behavior(kibi_claude_adapter,diagnostic_mode_not_enabled,append_hook_usage_records)
polarity: deny
claim_key: CLAIM-86D106B769E4B16A
claim_text: kibi-claude hooks must append hook usage records to the diagnostic usage log (.kb/usage.log, or the run's file under KIBI_DIAGNOSTIC_DIR) only when KIBI_DIAGNOSTIC_MODE is enabled
tags:
  - lane:ontology
  - predicate:conditional-behavior
  - telemetry
  - claude
id: FACT-PRED-claude-hook-telemetry-opt-in
type: fact
origin:
  kind: migration
  ref: kibi migrate v5->v6
  recorded_at: '2026-10-04T01:17:15.284Z'
---
