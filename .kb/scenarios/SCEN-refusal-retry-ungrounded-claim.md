---
title: A refused ungrounded modeled claim is retried with a placeholder fact
status: active
expects: success
origin:
  kind: agent
  recorded_at: '2026-12-29T12:41:30.284Z'
id: SCEN-refusal-retry-ungrounded-claim
type: scenario
---
Given a requirement upsert with a modeled claim and no grounding link, when it is refused, then the retry input adds a placeholder fact in plannedFacts and a requires_property link to it, and the claim's status is left as sent.