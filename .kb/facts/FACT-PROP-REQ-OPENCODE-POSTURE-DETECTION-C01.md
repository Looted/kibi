---
title: The OpenCode plugin must classify the workspace as root_active when .kb/manifest.json exists at the repository root and the canonical KB targets resolve
status: active
tags:
  - strict-lane
fact_kind: property_value
subject_key: kibi.opencode.kibi_plugin
property_key: posture_root_active
operator: eq
value_type: bool
value_bool: true
polarity: require
canonical_key: req.req_opencode_posture_detection.posture_root_active.eq.true
claim_key: CLAIM-E01E7F6127902206
claim_text: The OpenCode plugin must classify the workspace as root_active when .kb/manifest.json exists at the repository root and the canonical KB targets resolve
id: FACT-PROP-REQ-OPENCODE-POSTURE-DETECTION-C01
type: fact
origin:
  kind: migration
  ref: kibi migrate v5->v6
  recorded_at: '2026-10-04T01:17:15.284Z'
---
