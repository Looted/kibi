---
title: A firm-edit note that names a firm requirement without its statement is wrong
status: active
expects: rejection
tags:
  - negative-path
  - hooks
origin:
  kind: agent
  recorded_at: '2026-12-02T12:27:26.709Z'
id: SCEN-NEG-firm-edit-keeps-attests-statement-NOTE-WITHOUT-STATEMENT
type: scenario
---
Given an edit that lands in code implementing a firm requirement whose document is readable, when a harness's pre-edit note (or the commit gate's finding) names that requirement but leaves out its full statement or its version, as the notes did before for every requirement but the lead one, then the statement-line assertions in packages/agent-core/tests/decision-guard.test.ts, each harness's hook test and packages/cli/tests/public-mutation/impact/firm-edit-gate.mutation.test.ts fail.
