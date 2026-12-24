---
title: An edit in a nested checkout is not an edit of the enclosing workspace
status: active
expects: rejection
tags:
  - hooks
  - negative-path
text_ref: documentation/tests/e2e/packed/hooks-nested-checkout.test.ts
origin:
  kind: agent
  recorded_at: '2026-12-23T08:57:33.637Z'
id: SCEN-agent-hooks-nested-checkout-edit-not-counted
type: scenario
---
Given a Kibi workspace holding a Git worktree and a folder with its own knowledge base, when the agent edits a file of either one with an edit tool or an in-place shell command, then the hooks of the enclosing workspace neither remind about it nor record or look it up as one of its own files.