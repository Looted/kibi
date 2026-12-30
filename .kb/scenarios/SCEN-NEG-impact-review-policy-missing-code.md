---
title: Other rejections keep the generic code
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-18T15:57:07.812Z'
id: SCEN-NEG-impact-review-policy-missing-code
type: scenario
---
Given a rejection that is not listed as public and does not refuse the shape of an entity, such as a semantic contradiction, when an operation reports it on the CLI JSON route or MCP, the error code stays OPERATION_FAILED with retryable false rather than a code of its own.

packages/cli/tests/cli-errors.test.ts `publicRejectionCode` and packages/mcp/tests/server/tools-coverage.test.ts cover it.