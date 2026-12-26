---
title: A commit with an open assumption passes with a warning
status: active
expects: success
origin:
  kind: agent
  recorded_at: '2026-12-26T05:55:29.922Z'
id: SCEN-staged-firm-edit-assumed
type: scenario
---
Given a firm-code edit with verdict changes and an open assumption for the requirement and symbol, when kibi check --staged runs, then it warns and does not block.

## Context

Holds one claim of a rule the person approved on the wording card of 2026-12-25 (section 6 of the audit document).
