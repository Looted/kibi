---
title: Read and search hooks show requirements of symbols the code in view calls
status: active
expects: success
priority: should
tags:
  - hooks
  - read-rows
origin:
  kind: agent
  recorded_at: '2026-12-09T22:35:21.660Z'
id: SCEN-hook-read-called-symbol-rows
type: scenario
---
Given a handler that calls assertDailyQuota, a function implementing a requirement, when an agent reads the handler's lines or searches for them, then the hook shows that requirement after the requirements of symbols defined in the lines, as a row naming assertDailyQuota and its file, once per session and within the per-event and per-session limits. packages/agent-core/tests/read-context.test.ts exercises it. A requirement linked only to a configuration symbol is shown the same way, via a property key of at least six characters that the lines read, even through a property chain such as config.orders.limits.maxRefundsPerDay in a nested file.
