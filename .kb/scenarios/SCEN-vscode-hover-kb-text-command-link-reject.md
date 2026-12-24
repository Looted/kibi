---
title: VS Code rejects a command link written into a title
status: active
expects: rejection
origin:
  kind: agent
  recorded_at: '2026-12-24T14:37:38.658Z'
id: SCEN-vscode-hover-kb-text-command-link-reject
type: scenario
---
Given a requirement title written as a Markdown command link, a hover that would offer that command is rejected: the title shows as text, adds no link and enables no further command.
