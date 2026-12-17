---
title: Range Verdicts Unlike Gate = 0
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
property_key: range_verdicts_unlike_gate
canonical_key: kb-requirements-req-kibi-check-changed-base-ref-kb-md:kibi.check:range_verdicts_unlike_gate:eq:0
operator: eq
value_type: int
value_int: 0
claim_key: CLAIM-0F9424E8091A1CCB
claim_text: kibi check --changed --base <ref> and kb_check with changed:true and base must judge the commits merge-base(ref, HEAD)..HEAD as one commit onto the merge-base by the commit gate's rules, in a scratch repository that never writes the real index, HEAD or working tree; a symbol that already had no owner at the merge-base must be reported as inherited and not refuse, while a new unowned symbol, an unreviewed firm edit and every other refusal of the commit gate must refuse with exit code 1 and their codes.
origin:
  kind: agent
  recorded_at: '2026-12-17T15:53:07.849Z'
id: FACT-PROP-4D31EE9479FD6710
type: fact
---
