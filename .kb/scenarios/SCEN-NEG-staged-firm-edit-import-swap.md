---
title: A swapped import that firm code uses is blocked without a current receipt
status: active
priority: must
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-31T22:29:51.039Z'
id: SCEN-NEG-staged-firm-edit-import-swap
type: scenario
---
Given a declaration that implements a current firm requirement and uses a value name, when a commit binds that name to another module or export without touching the declaration's own lines, and no keeps receipt carries the current imports hash (none, or one recorded before the swap), then kibi check --staged reports a blocking firm_edit_unreviewed finding naming the swapped name and the commit is refused.