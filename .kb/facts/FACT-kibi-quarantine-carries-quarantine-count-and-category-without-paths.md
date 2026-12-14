---
title: carries quarantine count and category without paths
status: active
fact_kind: property_value
subject_key: kibi.telemetry.sync_quarantine
property_key: carries_quarantine_count_and_category_without_paths
operator: eq
value_type: bool
value_bool: true
canonical_key: kibi.telemetry.sync_quarantine.carries_quarantine_count_and_category_without_paths.eq.true
claim_key: CLAIM-E19E01EC07A390A8
claim_text: The kibi sync usage event must carry quarantineCount, a whole number capped at 100, and quarantineCategory, one error code from a closed set or mixed, and no path or message
text_ref: packages/agent-core/src/telemetry-signals.ts
origin:
  kind: agent
  recorded_at: '2026-12-14T11:11:33.482Z'
id: FACT-kibi-quarantine-carries-quarantine-count-and-category-without-paths
type: fact
---
