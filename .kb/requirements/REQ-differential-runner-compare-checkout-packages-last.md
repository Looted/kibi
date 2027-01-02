---
title: The differential runner must compare this checkout with the packages the last release published, as npm serves them under the latest dist-tag and installed once per release, and must refuse a corpus whose scenarios are malformed
status: open
firmness: default
origin:
  kind: agent
  ref: Maintainer decision, 2026-12-18, approving this statement as worded.
  approved_by: maintainer
  recorded_at: '2026-12-18T16:08:27.670Z'
rationale: The baseline has to be what users have installed, not a rebuilt copy of the branch, and a run that silently compared against the wrong release or skipped a malformed scenario would pass for the wrong reason. master's release.json names a release before npm has its packages, so it is not the baseline.
semantic_text: The differential runner must compare this checkout with the packages the last release published, as npm serves them under the latest dist-tag and installed once per release, and must refuse a corpus whose scenarios are malformed.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 6b15781e457bfb12b3271786858045c772f6e34a57ba7dc1b9f4c231c92d5e48
semantic_inventory:
  - claim_key: CLAIM-4DE1B5399392BE8E
    claim_text: The differential runner must compare this checkout with the packages the last release published, as npm serves them under the latest dist-tag
    role: normative
    status: modeled
    span:
      start: 0
      end: 141
  - claim_key: CLAIM-AD72A5B3DEBCD7D0
    claim_text: installed once per release, and must refuse a corpus whose scenarios are malformed
    role: normative
    status: modeled
    span:
      start: 146
      end: 228
    subjects:
      - kibi.ci.differential_gate
logic_claims:
  - CLAIM-4DE1B5399392BE8E
  - CLAIM-AD72A5B3DEBCD7D0
id: REQ-differential-runner-compare-checkout-packages-last
type: req
required_evidence: tested
---
The differential runner must compare this checkout with the packages the last release published, as npm serves them under the latest dist-tag and installed once per release, and must refuse a corpus whose scenarios are malformed.

## Context

The baseline has to be what users have installed, not a rebuilt copy of the branch, and a run that silently compared against the wrong release or skipped a malformed scenario would pass for the wrong reason. master's release.json names a release before npm has its packages, so it is not the baseline.

## Source

> Maintainer decision, 2026-12-18, approving this statement as worded.
