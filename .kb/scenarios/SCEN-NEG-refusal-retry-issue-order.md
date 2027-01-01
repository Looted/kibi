---
title: A later listed issue supplies the retry in place of an earlier one
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-29T16:57:50.423Z'
id: SCEN-NEG-refusal-retry-issue-order
type: scenario
---
Given a refusal that lists two issues that each have a retry, when the retry is built, then the correction of the later listed issue is not applied.