---
title: A level change under an open assumption commits with a warning
status: active
expects: success
origin:
  kind: agent
  recorded_at: '2026-12-26T05:55:55.501Z'
id: SCEN-decision-approval-assumed
type: scenario
---
Given a staged level change with no approval and an open assumption for exactly that change, when kibi check --staged runs, then it warns and passes.

## Context

Holds one claim of a rule the person approved on the wording card of 2026-12-25 (section 6 of the audit document).
