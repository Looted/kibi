---
title: 'Release notes: changeset claims linked to tests'
status: active
fact_kind: property_value
subject_key: kibi.release.notes
property_key: changeset_claims_linked_to_tests
operator: eq
value_type: bool
value_bool: true
origin:
  kind: agent
  recorded_at: '2026-12-18T14:47:30.046Z'
id: FACT-kibi-release-notes-changeset-claims-linked-to-tests
type: fact
claim_key: CLAIM-A76036969C698F60
claim_text: A pending changeset's claim of equivalence, refusal, universality or removal must link a test that asserts it through a public route, and the pre-commit hook, bun run release:check and CI must fail on a claim that does not
text_ref: REQ-changeset-claims-link-tests
tags:
  - strict-modeling
  - lane:strict
  - fact:property_value
---
