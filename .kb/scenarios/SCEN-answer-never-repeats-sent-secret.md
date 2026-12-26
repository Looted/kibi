---
title: A write sent with a secret is answered and recorded without the secret
status: active
expects: rejection
origin:
  kind: agent
  recorded_at: '2026-12-26T03:09:12.021Z'
id: SCEN-answer-never-repeats-sent-secret
type: scenario
---
Given a write call that holds a secret, quoted or not, inside a longer text or only under a secret field name, when it is refused over the CLI JSON route or kibi-mcp, then neither the message, the retry, the other parts of the answer nor the usage record holds the value.