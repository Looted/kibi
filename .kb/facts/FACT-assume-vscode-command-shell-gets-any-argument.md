---
status: active
fact_kind: property_value
subject_key: kibi.vscode.command_execution
property_key: non_identifier_shell_argument_count
operator: eq
value_type: int
title: A shell receives an argument that is not a plain identifier
value_int: 1
origin:
  kind: agent
  recorded_at: '2026-12-24T14:36:53.054Z'
id: FACT-assume-vscode-command-shell-gets-any-argument
type: fact
---
The situation the rule rejects: a command line for a shell built from an argument holding anything but plain identifier characters, as the string commands the extension used to build did.
