---
title: A contradicted verdict is written to its own file and read back from the working tree and the Git index
status: active
expects: success
priority: should
tags:
  - firmness
  - check
origin:
  kind: agent
  recorded_at: '2026-12-02T20:49:38.795Z'
id: SCEN-code-contradiction-store
type: scenario
---
Given an agent that records verdict contradicted for a firm requirement and symbol, when kb_review_firm_edit writes it, then it lands at .kb/code-contradictions/<requirement>/<symbol>--<digest>.json with the statement and code hashes; kb_check, kb_search and the hooks read it from the working tree, and kibi check --staged reads it from the Git index. packages/agent-core/tests/code-contradiction.test.ts, packages/cli/tests/public-mutation/impact/firm-edit-gate.mutation.test.ts and packages/cli/tests/consumer/code-contradiction.test.ts exercise it.