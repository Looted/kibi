---
title: A write refused with a secret in it shows <redacted> instead
status: active
expects: rejection
origin:
  kind: agent
  recorded_at: '2026-12-26T03:09:12.021Z'
id: SCEN-answer-never-repeats-sent-secret
type: scenario
---
Given a write call that holds a value Kibi reads as a secret, quoted or not, inside a longer text or only under a secret field name, when it is refused over the CLI JSON route or kibi-mcp, then its message, its retry and its usage record show <redacted> in place of that value.
