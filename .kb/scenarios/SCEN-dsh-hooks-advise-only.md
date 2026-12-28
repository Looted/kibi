---
title: A dsh turn gets Kibi context and one reminder, and only a contested pull request is denied
status: active
tags:
  - dsh
origin:
  kind: agent
  ref: 'Decision by Piotr Franczyk on 2026-12-25: chose "Both now" on the question "Build native Kibi packages for Pi and DeepSeek Harness now?". It approves building the package; the wording is the agent''s.'
  recorded_at: '2026-12-25T01:38:33.920Z'
id: SCEN-dsh-hooks-advise-only
type: scenario
expects: success
---
Given a Kibi repository with a firm requirement on a source file, when an agent is told a rule, reads and edits that file and tries to finish twice, then the rule note and the requirement arrive with the prompt and the tool results, one reminder is steered in, and every tool call and step keeps the decision dsh would have taken without the plugin. While an assumption is open, a call that opens a pull request is denied with the question.