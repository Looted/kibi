---
title: An assumption flow that breaks any of its promises is wrong
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-25T20:54:59.379Z'
id: SCEN-NEG-assumption-flow-breaks
type: scenario
---
Given an agent that records an assumption on a firm requirement, when the work stops to wait, a record lacks a part, the requirement changes, a keeps receipt is accepted on older code, a hook or the default branch lets it through, anything else is refused, a stop asks for signoff, signoff lists it later, an answered assumption stays open, an unapproved requirement item stays after its approval is recorded or after the change stops touching it, or a finding or CI run leaves out the question, then the assertions in packages/cli/tests/operations/assumption-inprocess.test.ts, packages/cli/tests/consumer/assumption-flow.test.ts, packages/cli/tests/commands/assumption-guard.test.ts or packages/agent-core/tests/unapproved-requirements.test.ts fail.