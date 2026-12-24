---
title: An ADR whose ledger no longer matches its statement is refused
status: active
expects: rejection
origin:
  kind: agent
  recorded_at: '2026-12-24T02:27:49.970Z'
id: SCEN-kibi-adr-ledger-drifted
type: scenario
---
Given a proved ADR, when a second rule is added to its statement or its ledger omits one of the claims, then kibi upsert, kibi sync and kibi check --staged refuse the ledger.