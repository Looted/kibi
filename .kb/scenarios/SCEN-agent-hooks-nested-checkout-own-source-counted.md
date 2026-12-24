---
title: The workspace's own source beside nested checkouts is still counted
status: active
expects: success
tags:
  - hooks
text_ref: documentation/tests/e2e/packed/hooks-nested-checkout.test.ts
origin:
  kind: agent
  recorded_at: '2026-12-23T08:57:35.464Z'
id: SCEN-agent-hooks-nested-checkout-own-source-counted
type: scenario
---
Given a Kibi workspace holding nested checkouts, when the agent edits a source file of the workspace itself, outside both of them, then the hooks count it and remind about it as usual.