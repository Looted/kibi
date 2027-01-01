---
claim_key: CLAIM-6462177363553AA8
claim_text: When KIBI_DIAGNOSTIC_MODE is enabled in an opted-in Kibi workspace, kibi-antigravity hooks must append Antigravity host usage records to the diagnostic usage log (.kb/usage.log, or the run's file under KIBI_DIAGNOSTIC_DIR) through @getkibi/agent-core and flush them before exiting
fact_kind: property_value
operator: eq
origin:
  kind: agent
  recorded_at: '2026-11-22T05:13:31.192Z'
property_key: diagnostic_mode_writes_usage_log
status: active
subject_key: kibi.antigravity.kibi_plugin
text_ref: REQ-antigravity-hook-usage-telemetry
title: kibi-antigravity writes usage telemetry to the diagnostic usage log when KIBI_DIAGNOSTIC_MODE is enabled
value_bool: true
value_type: bool
id: FACT-antigravity-diagnostic-telemetry-optin
type: fact
---
