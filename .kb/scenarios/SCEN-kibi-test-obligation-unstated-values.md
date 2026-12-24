---
title: A scenario that does not state an obligation's values covers nothing
status: active
expects: rejection
tags:
  - negative-path
text_ref: documentation/tests/e2e/packed/derived-test-obligations.test.ts
origin:
  kind: agent
  recorded_at: '2026-12-23T09:24:24.299Z'
id: SCEN-kibi-test-obligation-unstated-values
type: scenario
---
Given a requirement that closes a job's state transitions, and scenarios that assume no fact, are drafts, expect success or belong to another requirement, when its test obligations are derived, then the forbidden transition is reported uncovered. Only a non-draft scenario of the requirement that expects the rejection and assumes the reversed pair covers it.