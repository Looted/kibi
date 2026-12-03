---
title: A chore, a confirmed holds verdict or a requirement added after the change leaves it out of doubt
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-03T16:33:50.505Z'
id: SCEN-NEG-firm-requirement-code-changed-doubt-CHORE
type: scenario
---
Given a current firm requirement whose code only changed in commits typed chore, style, refactor, ci, build, docs or test after the change it records, or whose holds verdict the person recorded after the behaviour change, or that was added after every change to its code, when an agent searches for it or reads its code, then Kibi does not show it in doubt. packages/agent-core/tests/code-drift.test.ts exercises it.