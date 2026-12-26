---
title: An Agent Plugins client gets requirement context from the portable hooks
status: active
origin:
  kind: agent
  recorded_at: '2026-12-25T01:30:59.143Z'
id: SCEN-agent-plugin-portable-hooks
type: scenario
expects: success
---
**Given** a workspace with `.kb/` and an installed copy of the portable plugin
**When** the client sends session start, a prompt stating a rule, tool calls with their profiles, and stop
**Then** each event is answered with the brief, the rule note, the requirements behind the code and one continuation
**And** no tool call is approved, only a pull request made while an assumption is open is denied, and a workspace without `.kb/` gets no output.