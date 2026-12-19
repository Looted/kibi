---
title: Host hooks count no shell edit the same command undoes
status: active
fact_kind: property_value
subject_key: kibi.host.hook_inputs
property_key: shell_edits_undone_in_command_counted
operator: eq
value_type: int
value_int: 0
claim_key: CLAIM-EFCF41E7357C338B
claim_text: A shell command that changes a file and then puts it back in the same command, by copying or moving back a backup it made of that file or with git checkout -- or git restore, in a step that runs whatever the steps between them return, must not count as an edit of that file in any host hook
text_ref: REQ-shell-command-changes-file-then-puts
tags:
  - strict-modeling
  - lane:strict
  - fact:property_value
origin:
  kind: agent
  recorded_at: '2026-12-18T16:20:29.922Z'
id: FACT-shell-undone-edit-not-counted
type: fact
---
Counts shell commands that change a file and put it back later in the same command (from a backup they made of it, or with git checkout -- or git restore, in a step that runs whatever the steps between return) that a host hook still counts as an edit of that file; zero means none.