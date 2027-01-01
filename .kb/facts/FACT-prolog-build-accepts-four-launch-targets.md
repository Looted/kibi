---
title: The SWI-Prolog build pipeline configuration must accept linux-x64-gnu, linux-arm64-gnu, darwin-arm64, and darwin-x64
status: closed
text_ref: scripts/swipl-spike.py
tags:
  - strict-modeling
  - confidence:1.00
  - confidence-band:high
  - provenance:scripts-swipl-spike-py
  - lane:strict
  - fact:property_value
fact_kind: property_value
subject_key: kibi.prolog.build_pipeline_validation
property_key: accepts_four_launch_targets
canonical_key: scripts-swipl-spike-py:kibi.prolog.build_pipeline_validation:accepts_four_launch_targets:eq:true
operator: eq
value_type: bool
value_bool: true
claim_key: CLAIM-094D2249E1CEDCCA
claim_text: The SWI-Prolog build pipeline configuration must accept linux-x64-gnu, linux-arm64-gnu, darwin-arm64, and darwin-x64
claim_span_start: 0
claim_span_end: 116
id: FACT-prolog-build-accepts-four-launch-targets
type: fact
origin:
  kind: migration
  ref: kibi migrate v5->v6
  recorded_at: '2026-10-04T01:17:15.284Z'
---
Superseded by FACT-prolog-build-accepts-five-launch-targets: win32-x64 was added as a fifth launch target (repackaged from the pinned upstream installer), so the accepted set is no longer four.