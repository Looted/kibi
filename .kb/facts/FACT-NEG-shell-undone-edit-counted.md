---
title: A host hook counts a shell edit the same command undid
status: active
fact_kind: property_value
subject_key: kibi.host.hook_inputs
property_key: shell_edits_undone_in_command_counted
operator: eq
value_type: int
value_int: 1
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-18T17:01:10.050Z'
id: FACT-NEG-shell-undone-edit-counted
type: fact
---
A shell command copies a file to a backup, edits it and copies the backup back after a semicolon, and a host hook still treats the command as an edit of that file.