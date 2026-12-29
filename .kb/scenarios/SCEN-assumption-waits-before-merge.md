---
title: An assumption commits, and the pull request and default branch wait
status: active
expects: success
origin:
  kind: agent
  recorded_at: '2026-12-25T13:42:58.525Z'
id: SCEN-assumption-waits-before-merge
type: scenario
---
Given a firm requirement newer than the code it describes, when an agent records the side it recommends as an assumption, then the commit passes, the pull request and a merge to the default branch are refused with the question, and the person's words close it. An item for an agent-written requirement past its grace period is listed until the requirement records the person's approval, or the change no longer touches it.