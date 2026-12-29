---
title: Refused when a changes verdict without an assumption gets into a commit
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-26T05:55:32.462Z'
id: SCEN-NEG-staged-firm-edit-assumed
type: scenario
---
Given a firm-code edit with verdict changes and no open assumption, when kibi check --staged runs, then letting it through is a failure.

## Context

Holds one claim of a rule the person approved on the wording card of 2026-12-25 (section 6 of the audit document).
