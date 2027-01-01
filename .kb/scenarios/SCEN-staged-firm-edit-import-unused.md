---
title: Reordered or unused imports in a file recorded as firm code need no review
status: active
priority: must
expects: success
tags:
  - firmness
  - check
origin:
  kind: agent
  recorded_at: '2026-12-31T22:29:49.899Z'
id: SCEN-staged-firm-edit-import-unused
type: scenario
---
Given a JS or TS file that one record places as a whole and that implements a current firm requirement, when a commit only reorders its imports or adds or removes imports nothing in the file uses, with the side-effect imports unchanged, then kibi check --staged reports no blocking firm-edit finding and names the file in a non-blocking firm_edit_import_only_skipped finding.