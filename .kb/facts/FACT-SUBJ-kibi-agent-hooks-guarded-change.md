---
title: 'Agent hooks: changes the person decides'
status: active
fact_kind: subject
subject_key: kibi.agent_hooks.guarded_change
tags:
  - levels
origin:
  kind: agent
  recorded_at: '2026-11-25T14:06:28.906Z'
id: FACT-SUBJ-kibi-agent-hooks-guarded-change
type: fact
---
What each host's Kibi hook does with an edit that changes the project's Kibi level, or an edit or Kibi write that lowers a requirement's required_evidence: every host only warns the agent that the change is the person's decision and that kibi check --staged blocks the commit until they approve it at signoff. No host asks the person, denies the call or stops it. It is not the level itself (kibi.level), how kibi check enforces a floor (kibi.evidence_floor), nor the approval record and commit gate (kibi.decision_approval).