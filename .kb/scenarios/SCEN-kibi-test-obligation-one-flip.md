---
title: A scenario that exercises one MC/DC flip covers no other obligation
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-23T02:28:18.496Z'
id: SCEN-kibi-test-obligation-one-flip
type: scenario
---
Given a permit rule over `authenticated` and `active` with an exception for `suspended`, and a rejection scenario that assumes `authenticated` denied and `active` asserted, when the requirement's test obligations are derived, then only the `authenticated` flip is covered. The `active` flip and the exception override stay uncovered.