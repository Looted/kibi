---
title: A directive comment or a change to a decorator or documentation comment is never classified as plain
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-16T14:06:51.363Z'
id: SCEN-NEG-CLASSIFIER
type: scenario
---
Given an edit of a comment with directive punctuation or a tool keyword, a documentation or multi-line block comment or a decorator, when the classifier compares the symbol's code before and after, then the change is an edit of the code. packages/agent-core/tests/declaration-text.test.ts and packages/agent-core/tests/comment-syntax.test.ts exercise it.