---
title: A requirement whose fact names and witnesses every member is tested, and a member added only in the code drops it
status: active
expects: success
priority: should
tags:
  - proof
origin:
  kind: agent
  recorded_at: '2026-12-18T18:17:06.987Z'
id: SCEN-kibi-domain-proof-ladder
type: scenario
---
Given a requirement that is tested with a set fact naming a code-read domain, when the code gains a member the fact does not name, then kibi coverage reports domain_member_unnamed and the requirement is below tested until the fact names it and a passing receipt witnesses it. packages/cli/tests/consumer/domain-coverage.test.ts runs it.
