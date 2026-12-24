---
title: Shared agent-core session state store
status: active
fact_kind: subject
subject_key: kibi.agent_core.session_state
origin:
  kind: agent
  recorded_at: '2026-12-23T00:22:41.161Z'
id: FACT-SUBJECT-agent-core-session-state
type: fact
---
createSessionStateStore in packages/agent-core/src/session-state-store.ts: the per-session JSON file, its lock and the directories above it, where the files a session read, edited, checked and was reminded of are kept between hook processes.
