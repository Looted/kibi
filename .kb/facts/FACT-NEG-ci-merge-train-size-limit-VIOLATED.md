---
title: The merge train boards an oversized pull request
status: active
fact_kind: property_value
subject_key: kibi.ci.merge_train
property_key: pull_requests_boarded_over_the_size_limit_without_override
operator: eq
value_type: int
value_int: 1
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-18T14:44:34.212Z'
id: FACT-NEG-ci-merge-train-size-limit-VIOLATED
type: fact
---
A pull request over the line or file limit boards without the override label, or large generated files count against a small change.