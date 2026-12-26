---
title: 'Assumption flow: hooks that let the pull request open is zero'
status: active
fact_kind: property_value
subject_key: kibi.assumption
property_key: hooks_that_let_the_pull_request_open
operator: eq
value_type: int
value_int: 0
claim_key: CLAIM-82778D58531D37C7
claim_text: While an assumption is open, every host's hook that sees a command or tool call that opens a pull request or marks one ready for review must refuse it, listing each open assumption with its question, the agent's recommendation and how to roll it back
origin:
  kind: agent
  recorded_at: '2026-12-25T20:47:55.428Z'
id: FACT-assumption-hooks-that-let-the-pull-request-open
type: fact
---
