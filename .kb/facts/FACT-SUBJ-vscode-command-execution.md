---
title: How the Kibi VS Code extension executes external commands
status: active
fact_kind: subject
subject_key: vscode.command_execution
origin:
  kind: agent
  recorded_at: '2026-12-24T13:37:11.124Z'
id: FACT-SUBJ-vscode-command-execution
type: fact
---
The child processes the Kibi VS Code extension starts itself: the kibi CLI queries behind the Code Lens and hovers, and the kibi-mcp lookup on PATH.
