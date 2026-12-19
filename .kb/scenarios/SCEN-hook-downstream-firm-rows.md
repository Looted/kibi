---
title: Read and pre-edit hooks show firm requirements of code that imports the file
status: active
expects: success
priority: must
tags:
  - hooks
  - read-rows
origin:
  kind: agent
  recorded_at: '2026-12-12T10:21:00.000Z'
id: SCEN-hook-downstream-firm-rows
type: scenario
---
Given a firm requirement implemented by a linked module that imports parse.ts and that shares at least one meaningful word with the code in view (a symbol being read or edited, or the file's name), when an agent reads parse.ts or is about to edit it, then the hook shows that requirement as a row naming the importing symbol and its file, within the per-event row cap and the character limit of the code's own rows, and a read row or an edit note that named it first stands for the other, so it is shown once per session. When the code in view has no indexed words at all, nothing is filtered. A word that more than half of the firm rules of that module and its importers share does not count as a shared meaningful word, unless no rule shares a rarer one, so the share of the module's rules among which a meaningful word is found stays at or below one half. packages/agent-core/tests/downstream-consumers.test.ts exercises it.