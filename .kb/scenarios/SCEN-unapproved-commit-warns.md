---
title: The commit passes and signoff lists the requirement
status: active
expects: success
origin:
  kind: agent
  recorded_at: '2026-12-26T05:56:26.623Z'
id: SCEN-unapproved-commit-warns
type: scenario
---
Given an agent's must requirement past its grace period that code implements, when a change touching it is committed, then the check reports it without blocking and signoff lists it.

## Context

Holds one claim of a rule the person approved on the wording card of 2026-12-25 (section 6 of the audit document).
