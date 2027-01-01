---
title: The OpenCode plugin must invalidate its guidance cache when .kb/manifest.json or the workspace posture changes
status: active
tags:
  - strict-lane
fact_kind: property_value
subject_key: kibi.opencode.kibi_plugin
property_key: cache_invalidated_on_posture_change
operator: eq
value_type: bool
value_bool: true
polarity: require
canonical_key: req.req_opencode_guidance_caching.cache_invalidated_on_posture_change.eq.true
claim_key: CLAIM-E7B129CC05192C7A
claim_text: The OpenCode plugin must invalidate its guidance cache when .kb/manifest.json or the workspace posture changes
origin:
  kind: agent
  ref: 'Maintainer decision, 2026-11-03, approving the requirements audit fixes (exact bundled skill sets, the kibi-provable-code skill requirement, requirement body cleanup, firmness relabelling and neutral origin references): "Yes, do both suggested." Atomic clause rewrite of the migrated requirement body (kibi migrate v5->v6).'
  approved_by: maintainer
  recorded_at: '2026-11-03T11:35:21.000Z'
id: FACT-PROP-REQ-OPENCODE-GUIDANCE-CACHING-C04
type: fact
---
