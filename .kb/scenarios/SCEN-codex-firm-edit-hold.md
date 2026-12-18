---
title: Codex denies the first edit of firm code once per requirement per session, with a reason
status: active
expects: success
priority: must
tags:
  - codex
  - hooks
  - firm-edit
origin:
  kind: agent
  recorded_at: '2026-12-17T22:57:20.012Z'
id: SCEN-codex-firm-edit-hold
type: scenario
---
Given an opted-in workspace with code that implements a current firm requirement, when Codex's PreToolUse hook receives the first edit of that code in a session (an apply_patch, a write or edit tool call, or a shell call that writes the file in place), then it returns a deny with a reason that names the rule, tells the agent to ask the person before an edit that breaks it or to make the same edit again when it keeps it, and to record its verdict with kb_review_firm_edit. The same edit made again, and any later edit of code implementing the same requirement in that session, is not denied; a second requirement is denied once; an edit of code that implements no firm requirement, a read, a search and a Kibi call are never denied; and no hook writes to .kb.

packages/codex/tests/hook-runner.test.ts runs the plugin's own hook command for this: "Codex hook command firm-edit hold (end to end)".
