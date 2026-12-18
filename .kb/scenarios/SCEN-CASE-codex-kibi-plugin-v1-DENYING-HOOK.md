---
title: kibi-codex hooks deny nothing but the first edit of firm code, not a .kb edit, a Kibi call or a repeated edit
status: active
expects: rejection
tags:
  - negative-path
  - edge-case
origin:
  kind: agent
  recorded_at: '2026-10-30T15:59:33.088Z'
id: SCEN-CASE-codex-kibi-plugin-v1-DENYING-HOOK
type: scenario
---
Given an opted-in workspace with a firm requirement, when the agent submits a rule-stating prompt, patches other source, patches a file under .kb, calls a Kibi MCP tool, repeats an edit of firm code that was already held in the session, and then stops, then no hook result denies the call or stops the session: PreToolUse returns at most allow, only Stop returns a block decision, and that block continues the turn. The one denial a hook may return is the first edit of code implementing a firm requirement, once per requirement per session.

This covers the value outside the set, a hook outcome other than reminder, warning, stop continuation or the firm-edit denial, such as a deny of a .kb edit, of a Kibi call or of a repeated edit. packages/codex/tests/hook-runner.test.ts "the only call a hook denies is the first edit of firm code: .kb edits and Kibi calls go ahead, and Stop only continues the turn" exercises it.
