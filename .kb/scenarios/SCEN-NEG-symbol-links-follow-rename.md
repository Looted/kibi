---
title: A rename that is not one-to-one moves no link
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-09T22:30:12.676Z'
id: SCEN-NEG-symbol-links-follow-rename
type: scenario
---
Given a linked function whose definition changed as well as its name, or an old definition that two new declarations match, when kibi sync runs, then it moves no link and reports none, leaving the record on the old name for the existing checks to report. packages/cli/tests/commands/sync/symbol-renames.test.ts exercises it.
