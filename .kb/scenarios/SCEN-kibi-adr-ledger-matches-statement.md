---
title: An ADR whose ledger matches its statement is accepted
status: active
expects: success
origin:
  kind: agent
  recorded_at: '2026-12-24T02:27:47.702Z'
id: SCEN-kibi-adr-ledger-matches-statement
type: scenario
---
Given an ADR whose ledger states every claim of its statement, when kibi sync and kibi prove have run, then the ADR compiles and its claims are graded.