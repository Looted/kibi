---
title: An unread macro in an Objective-C class blocks only its own place
status: active
expects: success
text_ref: packages/cli/tests/commands/check-staged-cfamily-macros.test.ts
origin:
  kind: agent
  recorded_at: '2026-12-29T06:39:47.466Z'
id: SCEN-cfamily-staged-contains-objc-macro
type: scenario
---
Given an Objective-C class with a macro Kibi cannot read, when a commit changes a method beside it, then the staged check passes, and when it changes a line of the macro's part, then it names those lines and the macro and refuses the commit.