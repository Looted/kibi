---
title: A keeps review without the current statement version is refused
status: active
expects: rejection
tags:
  - negative-path
  - firmness
origin:
  kind: agent
  recorded_at: '2026-12-02T12:14:13.986Z'
id: SCEN-NEG-firm-edit-keeps-attests-statement-UNSEEN
type: scenario
---
Given a kb_review_firm_edit call with verdict keeps that carries no statementVersion, or a version of an older statement (in the stale-record case, an agent judging only its own diff), when Kibi plans the receipt, then the whole call is refused, nothing is written, and the refusal quotes each such requirement's full current statement with its version and tells the agent to record changes and name the contradicted part if any part is false of the code. A changes verdict needs no version. packages/cli/tests/public-mutation/operations/firm-edit-review.mutation.test.ts and packages/cli/tests/consumer/firm-edit-review.test.ts exercise it.
