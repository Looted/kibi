---
title: The OpenCode plugin must classify the workspace as root_uninitialized when there is no root .kb/manifest.json but the root declares Kibi intent
status: active
tags:
  - strict-lane
fact_kind: property_value
subject_key: kibi.opencode.kibi_plugin
property_key: posture_root_uninitialized
operator: eq
value_type: bool
value_bool: true
polarity: require
canonical_key: req.req_opencode_posture_detection.posture_root_uninitialized.eq.true
claim_key: CLAIM-A84138C288B72584
claim_text: The OpenCode plugin must classify the workspace as root_uninitialized when there is no root .kb/manifest.json but the root declares Kibi intent
origin:
  kind: agent
  ref: 'Maintainer decision, 2026-11-03, approving the requirements audit fixes (exact bundled skill sets, the kibi-provable-code skill requirement, requirement body cleanup, firmness relabelling and neutral origin references): "Yes, do both suggested." Atomic clause rewrite of the migrated requirement body (kibi migrate v5->v6).'
  approved_by: maintainer
  recorded_at: '2026-11-03T11:35:21.000Z'
id: FACT-PROP-REQ-OPENCODE-POSTURE-DETECTION-C03
type: fact
---
