---
title: A domain member nobody covers is never passed silently
status: active
expects: rejection
priority: should
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-18T14:52:00.385Z'
id: SCEN-NEG-kibi-domain-member-coverage
type: scenario
---
Given a requirement whose set fact names a code-read domain, when the code gains a member the fact does not name or no passing test witnesses, then Kibi refuses that outcome: kibi check reports it and the commit gate refuses the commit that adds the member. packages/cli/tests/consumer/domain-coverage.test.ts exercises it through the CLI.
