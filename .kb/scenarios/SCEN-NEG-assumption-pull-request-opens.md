---
title: A hook that lets a pull request open on an assumption is wrong
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-25T20:48:37.593Z'
id: SCEN-NEG-assumption-pull-request-opens
type: scenario
---
Given an open assumption, when a host's hook lets a command or tool call open a pull request, then the assertions in packages/cli/tests/operations/assumption-inprocess.test.ts and packages/cli/tests/consumer/assumption-flow.test.ts fail.