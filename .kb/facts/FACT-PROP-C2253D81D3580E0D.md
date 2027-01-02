---
title: kibi check --changed --base <ref> and kb_check with changed:true and base must judge the commits merge-base(ref, HEAD)..HEAD as one commit onto the merge-base exactly as kibi check --staged would judge the same diff, in a scratch repository that never writes the real index, HEAD or working tree, and must refuse with exit code 1 and the gate's own codes whenever that gate would refuse
status: active
text_ref: .kb/requirements/REQ-kibi-check-changed-base-ref-kb.md
tags:
  - strict-modeling
  - confidence:0.90
  - confidence-band:high
  - provenance:kb-requirements-req-kibi-check-changed-base-ref-kb-md
  - lane:strict
  - fact:property_value
fact_kind: property_value
subject_key: kibi.check
property_key: range_verdicts_unlike_staged_gate
canonical_key: kb-requirements-req-kibi-check-changed-base-ref-kb-md:kibi.check:range_verdicts_unlike_staged_gate:eq:0
operator: eq
value_type: int
value_int: 0
claim_key: CLAIM-11C9113AB80BEAD9
claim_text: kibi check --changed --base <ref> and kb_check with changed:true and base must judge the commits merge-base(ref, HEAD)..HEAD as one commit onto the merge-base exactly as kibi check --staged would judge the same diff, in a scratch repository that never writes the real index, HEAD or working tree, and must refuse with exit code 1 and the gate's own codes whenever that gate would refuse.
origin:
  kind: agent
  recorded_at: '2026-12-17T16:41:08.237Z'
id: FACT-PROP-C2253D81D3580E0D
type: fact
---
