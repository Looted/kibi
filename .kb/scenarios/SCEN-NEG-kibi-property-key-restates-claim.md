---
title: A long property key makes kibi check fail
status: active
expects: rejection
priority: must
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-26T08:22:46.057Z'
id: SCEN-NEG-kibi-property-key-restates-claim
type: scenario
---
Given a grounded fact whose property key has seven or more words, when kibi check runs, then the key must not fail the check: it is reported as a non-blocking diagnostic only.