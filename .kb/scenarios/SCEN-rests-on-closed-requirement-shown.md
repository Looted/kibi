---
title: A current requirement shows what the closed requirement it replaced still rested on
status: active
expects: success
priority: must
tags:
  - supersession
  - search
  - hooks
origin:
  kind: agent
  recorded_at: '2026-12-13T08:38:32.224Z'
id: SCEN-rests-on-closed-requirement-shown
type: scenario
---
Given REQ-bay-old (closed) resting on 'Only three test pallets are left on the dock' and 'Bays are numbered', and REQ-bay-new superseding it with rests_on 'Bays are numbered', when an agent reads REQ-bay-new through kb_query, kb_search or a read hook, then the result also shows 'still rested on by REQ-bay-old (closed)' with the dock sentence. packages/agent-core/tests/retrieval.test.ts, packages/agent-core/tests/read-context.test.ts, packages/cli/tests/search-answer.test.ts and packages/cli/tests/consumer/upsert-assumptions.test.ts exercise it.