---
title: A decision on another tool call is rejected
status: active
expects: rejection
origin:
  kind: agent
  recorded_at: '2026-12-25T02:44:36.034Z'
id: SCEN-agent-plugin-portable-hooks-no-decision
type: scenario
---
**Given** an installed copy of the portable plugin
**When** the client asks its hooks before a tool call that opens no pull request, including an edit of code under a firm requirement
**Then** no handler output allows or denies the call, so the client's own permission flow stays in charge.