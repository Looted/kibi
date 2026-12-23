---
title: The commit gate leaves a loaded file unread
status: active
fact_kind: property_value
subject_key: kibi.domain_staged_read
property_key: loaded_files_not_read_from_index
operator: eq
value_type: int
value_int: 1
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-19T17:14:14.627Z'
id: FACT-NEG-kibi-domain-staged-read
type: fact
---
A domain whose file imports a module through an alias, a workspace package or a linked directory is read without that module, so a comment-only edit is refused as unreadable and a member added in the module passes the commit gate.