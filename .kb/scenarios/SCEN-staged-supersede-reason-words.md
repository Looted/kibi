---
title: kibi check --staged reports a staged requirement that supersedes another without a twelve-word Why this changed section
status: active
expects: success
tags:
  - check
  - staged
origin:
  kind: agent
  recorded_at: '2026-12-17T01:59:25.001Z'
id: SCEN-staged-supersede-reason-words
type: scenario
---
Given a staged requirement that supersedes another and has no Why this changed section of at least twelve words, when kibi check --staged runs, it reports the requirement, as kibi check does.