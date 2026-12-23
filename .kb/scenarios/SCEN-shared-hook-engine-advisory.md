---
title: Every event of the shared hook engine is answered with an advisory allow
status: active
priority: must
expects: success
origin:
  kind: agent
  recorded_at: '2026-12-23T22:48:33.552Z'
id: SCEN-shared-hook-engine-advisory
type: scenario
---
A hook adapter sends each event of a session, among them a direct edit under `.kb/`, and the engine cannot always store its state; every answer is an allow, at most with advice about the edit or the failure.