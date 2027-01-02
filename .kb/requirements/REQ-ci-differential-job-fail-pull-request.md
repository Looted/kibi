---
title: The CI differential job must fail a pull request when a hunt-corpus scenario's normalized output differs between the last published release and this checkout without a pending changeset or a changelog entry newer than that release declaring that scenario, when a declared scenario does not differ, or when this checkout does not show the fixed behaviour the scenario asserts
status: open
firmness: default
origin:
  kind: agent
  ref: Maintainer decision, 2026-12-18, approving this statement as worded.
  approved_by: maintainer
  recorded_at: '2026-12-18T16:08:18.165Z'
rationale: Unit tests, proofs and kibi check measure the author's own model of a change, so a regression against the last release on inputs the author did not choose escaped review in the pre-release hunt. Running one corpus against the published packages and the candidate makes every difference a decision recorded in a changeset. The version step consumes the changesets, so the same decision stays readable in the changelog entries until the release is published.
semantic_text: The CI differential job must fail a pull request when a hunt-corpus scenario's normalized output differs between the last published release and this checkout without a pending changeset or a changelog entry newer than that release declaring that scenario, when a declared scenario does not differ, or when this checkout does not show the fixed behaviour the scenario asserts.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 3929d8b7eb93b5a855841e42eee7a1053bd28b13c460e700685740c294b8c8f8
semantic_inventory:
  - claim_key: CLAIM-58A8833B0AAB3E73
    claim_text: The CI differential job must fail a pull request when a hunt-corpus scenario's normalized output differs between the last published release and this checkout without a pending changeset or a changelog entry newer than that release declaring that scenario, when a declared scenario does not differ, or when this checkout does not show the fixed behaviour the scenario asserts
    role: normative
    status: modeled
    span:
      start: 0
      end: 374
logic_claims:
  - CLAIM-58A8833B0AAB3E73
id: REQ-ci-differential-job-fail-pull-request
type: req
required_evidence: tested
---
The CI differential job must fail a pull request when a hunt-corpus scenario's normalized output differs between the last published release and this checkout without a pending changeset or a changelog entry newer than that release declaring that scenario, when a declared scenario does not differ, or when this checkout does not show the fixed behaviour the scenario asserts.

## Context

Unit tests, proofs and kibi check measure the author's own model of a change, so a regression against the last release on inputs the author did not choose escaped review in the pre-release hunt. Running one corpus against the published packages and the candidate makes every difference a decision recorded in a changeset. The version step consumes the changesets, so the same decision stays readable in the changelog entries until the release is published.

## Source

> Maintainer decision, 2026-12-18, approving this statement as worded.
