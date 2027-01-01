---
title: The OpenCode plugin must classify the workspace as vendored_only when Kibi is present only in vendored dependencies
status: active
tags:
  - strict-lane
fact_kind: property_value
subject_key: kibi.opencode.kibi_plugin
property_key: posture_vendored_only
operator: eq
value_type: bool
value_bool: true
polarity: require
canonical_key: req.req_opencode_posture_detection.posture_vendored_only.eq.true
claim_key: CLAIM-CCAADD688C493D49
claim_text: The OpenCode plugin must classify the workspace as vendored_only when Kibi is present only in vendored dependencies
origin:
  kind: agent
  ref: 'Maintainer decision, 2026-11-03, approving the requirements audit fixes (exact bundled skill sets, the kibi-provable-code skill requirement, requirement body cleanup, firmness relabelling and neutral origin references): "Yes, do both suggested." Atomic clause rewrite of the migrated requirement body (kibi migrate v5->v6).'
  approved_by: maintainer
  recorded_at: '2026-11-03T11:35:21.000Z'
id: FACT-PROP-REQ-OPENCODE-POSTURE-DETECTION-C04
type: fact
---
