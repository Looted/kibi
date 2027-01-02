---
title: The release dry-run workflow must not be able to publish
status: active
tags:
  - strict-modeling
  - lane:strict
  - fact:property_value
text_ref: .github/workflows/release-pack.yml
fact_kind: property_value
subject_key: kibi.prolog.bundled_release
property_key: dry_run_can_publish
operator: eq
value_type: bool
value_bool: false
canonical_key: github-workflows-release-pack-yml:kibi.prolog.bundled_release:dry_run_can_publish:eq:false
claim_key: CLAIM-394EBFBE57F6F403
claim_text: The release dry-run workflow must not be able to publish
claim_span_start: 268
claim_span_end: 324
id: FACT-prolog-bundled-release-dry-run-can-publish
type: fact
origin:
  kind: migration
  ref: kibi migrate v5->v6
  recorded_at: '2026-10-04T01:17:15.284Z'
---
