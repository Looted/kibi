---
title: A change beside a part only macros keep from parsing is judged as in any file
status: active
expects: success
text_ref: packages/cli/tests/commands/check-staged-cfamily-macros.test.ts
origin:
  kind: agent
  recorded_at: '2026-12-27T12:23:12.838Z'
id: SCEN-cfamily-staged-contains-macro-part
type: scenario
---
Given a C++ file with a part that does not parse only because of the macros in it, when a commit in a repository with no impact policy changes other lines or only moves that part, then the staged check judges the change as in any file and says nothing of the part.