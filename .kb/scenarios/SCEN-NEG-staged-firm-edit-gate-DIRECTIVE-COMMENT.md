---
title: A staged change of a directive, documentation or multi-line block comment, or a decorator, in firm code is still blocked
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-16T13:33:46.209Z'
id: SCEN-NEG-staged-firm-edit-gate-DIRECTIVE-COMMENT
type: scenario
---
Given a staged change inside a symbol that implements a current firm requirement that edits a comment with directive punctuation or a tool keyword, a documentation comment, a multi-line block comment, a decorator or a comment above the file's first declaration, and no current keeps receipt, when kibi check --staged runs, then it reports a blocking firm_edit_unreviewed finding and the commit is refused. packages/cli/tests/consumer/firm-edit-comment-only.test.ts and packages/cli/tests/commands/check-staged-comment-languages.test.ts exercise it.