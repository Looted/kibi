---
title: A staged superseding requirement without a Why this changed section passes kibi check --staged
status: active
expects: rejection
tags:
  - negative-path
  - check
  - staged
origin:
  kind: agent
  recorded_at: '2026-12-17T01:59:26.080Z'
id: SCEN-NEG-staged-supersede-reason-words
type: scenario
---
Given a staged requirement that supersedes another without a Why this changed section of twelve words, when kibi check --staged reports nothing, the test's assertion on the finding fails.