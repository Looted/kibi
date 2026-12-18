---
title: A domain-bound requirement with an uncovered member is never called tested
status: active
expects: rejection
priority: should
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-18T18:17:08.320Z'
id: SCEN-NEG-kibi-domain-proof-ladder
type: scenario
---
Given a domain-bound requirement whose code has a member the fact does not name or no passing receipt witnesses, Kibi refuses to report it as tested or proved. packages/cli/tests/consumer/domain-coverage.test.ts and packages/core/tests/requirement_proof.plt check it.
