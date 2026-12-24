---
title: A test whose only assertion is text is reported
status: active
expects: rejection
tags:
  - negative-path
text_ref: packages/cli/tests/consumer/test-strength-primitives.test.ts
origin:
  kind: agent
  recorded_at: '2026-12-23T09:31:22.970Z'
id: SCEN-kibi-test-strength-text-assertion
type: scenario
---
Given a test whose assertion is written only in a comment and a string, when a consumer passes the test file to the published oracle analyzer, then the test is reported as having no assertion; accepting it as asserting is rejected.