---
title: The OpenCode plugin must run kibi sync debounced and non-blocking after file edits that can change the KB
status: active
tags:
  - strict-lane
fact_kind: property_value
subject_key: kibi.opencode.kibi_plugin
property_key: sync_debounced_non_blocking
operator: eq
value_type: bool
value_bool: true
polarity: require
canonical_key: req.req_opencode_background_sync.sync_debounced_non_blocking.eq.true
claim_key: CLAIM-53B3F9ACBFD02FCD
claim_text: The OpenCode plugin must run kibi sync debounced and non-blocking after file edits that can change the KB
id: FACT-PROP-REQ-OPENCODE-BACKGROUND-SYNC-C01
type: fact
origin:
  kind: migration
  ref: kibi migrate v5->v6
  recorded_at: '2026-10-04T01:17:15.284Z'
---
