---
title: 'Release notes: changesets do not contradict'
status: active
fact_kind: property_value
subject_key: kibi.release.notes
property_key: changesets_do_not_contradict
operator: eq
value_type: bool
value_bool: true
origin:
  kind: agent
  recorded_at: '2026-12-18T14:47:41.073Z'
id: FACT-kibi-release-notes-changesets-do-not-contradict
type: fact
claim_key: CLAIM-2F58757996FEE654
claim_text: Two pending changesets that take opposite sides of one error code or one pair of named subjects must fail the pre-commit hook, bun run release:check and CI
text_ref: REQ-changeset-claims-no-contradiction
tags:
  - strict-modeling
  - lane:strict
  - fact:property_value
---
