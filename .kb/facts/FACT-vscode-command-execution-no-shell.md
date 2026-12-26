---
status: active
fact_kind: property_value
subject_key: kibi.vscode.command_execution
property_key: non_identifier_shell_argument_count
operator: eq
value_type: int
title: The VS Code extension puts no non-identifier argument through a shell
value_int: 0
text_ref: REQ-vscode-commands-without-a-shell
claim_key: CLAIM-DD94D00B845E04E6
claim_text: The VS Code extension must run its own commands with an argument list, using a shell only for the Windows kibi.cmd shim when every argument is a plain identifier
origin:
  kind: agent
  recorded_at: '2026-12-24T14:36:49.288Z'
id: FACT-vscode-command-execution-no-shell
type: fact
---
queryKibi offers the kibi.cmd shim to a shell only on Windows and only when isCmdSafeArgument accepts every argument; every other command is started from an argument list.
