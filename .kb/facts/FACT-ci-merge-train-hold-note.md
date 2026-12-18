---
title: The merge train tells a held pull request why once and keeps its label
status: active
fact_kind: property_value
subject_key: kibi.ci.merge_train
property_key: held_pull_requests_without_one_note_per_reason_set_or_without_label
operator: eq
value_type: int
value_int: 0
tags:
  - strict-modeling
  - lane:strict
  - fact:property_value
origin:
  kind: agent
  recorded_at: '2026-12-18T14:51:08.158Z'
claim_key: CLAIM-B0A57A43184D55C8
claim_text: The merge train comments once per reason on a pull request it holds back and keeps its train label, so the pull request boards when the hold clears
id: FACT-ci-merge-train-hold-note
type: fact
---
Counts pull requests the merge train holds back without one comment naming each reason, with a second comment for the same reasons on a later run, or after taking the train label off; zero means it comments once per reason set and keeps the label.