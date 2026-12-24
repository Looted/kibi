---
title: No mutation is planned inside a string or a comment
status: active
expects: rejection
tags:
  - negative-path
text_ref: packages/cli/tests/consumer/test-strength-primitives.test.ts
origin:
  kind: agent
  recorded_at: '2026-12-23T09:31:25.911Z'
id: SCEN-kibi-test-strength-text-mutation
type: scenario
---
Given a source span with operators inside a block comment, quoted strings and the text of a template literal, when a consumer plans micro-mutations, then only the operator the template literal interpolates is planned.