---
title: Refused when an unassumed change passes or an assumed one blocks
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-26T05:55:57.918Z'
id: SCEN-NEG-decision-approval-assumed
type: scenario
---
Given a staged level or floor change, when it passes with neither approval nor assumption, or is blocked despite an open assumption for it, then that is a failure.

## Context

Holds one claim of a rule the person approved on the wording card of 2026-12-25 (section 6 of the audit document).
