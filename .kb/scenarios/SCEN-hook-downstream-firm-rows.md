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
  recorded_at: '2026-12-11T17:53:52.399Z'
id: SCEN-hook-downstream-firm-rows
type: scenario
---
Given a firm requirement implemented by a linked module that imports parse.ts, when an agent reads parse.ts or is about to edit it, then the hook shows that requirement as a row naming the importing symbol and its file, within the per-event row cap and the character limit of the code's own rows, and a read row or an edit note that named it first stands for the other, so it is shown once per session. packages/agent-core/tests/downstream-consumers.test.ts exercises it.