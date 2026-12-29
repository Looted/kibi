---
title: Refused when the commit blocks or signoff omits it
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-26T05:56:29.110Z'
id: SCEN-NEG-unapproved-commit-warns
type: scenario
---
Given such a requirement, when the commit is blocked for it or signoff leaves it out, then that is a failure.

## Context

Holds one claim of a rule the person approved on the wording card of 2026-12-25 (section 6 of the audit document).
