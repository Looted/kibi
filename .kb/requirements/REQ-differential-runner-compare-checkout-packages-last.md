---
title: The differential runner must compare this checkout with the packages the last release published,…
status: open
firmness: default
origin:
  kind: agent
  ref: Maintainer decision, 2026-12-18, approving this statement as worded.
  approved_by: maintainer
  recorded_at: '2026-12-18T16:08:27.670Z'
rationale: The baseline has to be what users have installed, not a rebuilt copy of the branch, and a run that silently compared against the wrong release or skipped a malformed scenario would pass for the wrong reason.
semantic_text: The differential runner must compare this checkout with the packages the last release published, read from release.json on master and installed once per release, and must refuse a corpus whose scenarios are malformed.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: a3d056777dbe73095ac4d521bd50c07a956b1da8103283d73f567ca107a79a8a
semantic_inventory:
  - claim_key: CLAIM-1FF2731F919BD7A5
    claim_text: The differential runner must compare this checkout with the packages the last release published, read from release.json on master
    role: normative
    status: modeled
    span:
      start: 0
      end: 129
    subjects:
      - kibi.ci.differential_gate
  - claim_key: CLAIM-AD72A5B3DEBCD7D0
    claim_text: installed once per release, and must refuse a corpus whose scenarios are malformed
    role: normative
    status: modeled
    span:
      start: 134
      end: 216
    subjects:
      - kibi.ci.differential_gate
logic_claims:
  - CLAIM-1FF2731F919BD7A5
  - CLAIM-AD72A5B3DEBCD7D0
id: REQ-differential-runner-compare-checkout-packages-last
type: req
required_evidence: tested
---
The differential runner must compare this checkout with the packages the last release published, read from release.json on master and installed once per release, and must refuse a corpus whose scenarios are malformed.

## Context

The baseline has to be what users have installed, not a rebuilt copy of the branch, and a run that silently compared against the wrong release or skipped a malformed scenario would pass for the wrong reason.
