---
title: The CI differential job must fail a pull request when a hunt-corpus scenario's normalized output…
status: open
firmness: default
origin:
  kind: agent
  ref: Maintainer decision, 2026-12-18, approving this statement as worded.
  approved_by: maintainer
  recorded_at: '2026-12-18T16:08:18.165Z'
rationale: Unit tests, proofs and kibi check measure the author's own model of a change, so a regression against the last release on inputs the author did not choose escaped review in the pre-release hunt. Running one corpus against the published packages and the candidate makes every difference a decision recorded in a changeset.
semantic_text: The CI differential job must fail a pull request when a hunt-corpus scenario's normalized output differs between the last published release and this checkout without a pending changeset declaring that scenario, when a declared scenario does not differ, or when this checkout does not show the fixed behaviour the scenario asserts.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: aa95aa6e89ee07b70ceb90d0a49a0ff1be12835509173ab9f7193152dd788805
semantic_inventory:
  - claim_key: CLAIM-07186557A58187E9
    claim_text: The CI differential job must fail a pull request when a hunt-corpus scenario's normalized output differs between the last published release and this checkout without a pending changeset declaring that scenario, when a declared scenario does not differ, or when this checkout does not show the fixed behaviour the scenario asserts
    role: normative
    status: modeled
    span:
      start: 0
      end: 329
    subjects:
      - kibi.ci.differential_gate
logic_claims:
  - CLAIM-07186557A58187E9
id: REQ-ci-differential-job-fail-pull-request
type: req
required_evidence: tested
---
The CI differential job must fail a pull request when a hunt-corpus scenario's normalized output differs between the last published release and this checkout without a pending changeset declaring that scenario, when a declared scenario does not differ, or when this checkout does not show the fixed behaviour the scenario asserts.

## Context

Unit tests, proofs and kibi check measure the author's own model of a change, so a regression against the last release on inputs the author did not choose escaped review in the pre-release hunt. Running one corpus against the published packages and the candidate makes every difference a decision recorded in a changeset.
