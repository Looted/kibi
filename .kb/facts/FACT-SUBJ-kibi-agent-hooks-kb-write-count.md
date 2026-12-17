---
title: 'Agent hooks: which Kibi calls count as a KB write'
status: active
fact_kind: subject
subject_key: kibi.agent_hooks.kb_write_count
origin:
  kind: agent
  recorded_at: '2026-12-17T00:46:04.126Z'
id: FACT-SUBJ-kibi-agent-hooks-kb-write-count
type: fact
---
Which Kibi calls each agent host's hooks count as a KB write that records a requirement, for the Stop check and the signoff reminder: an applied kb_supersede counts, a plan-only call or a dry run does not. It is not what the write stores (kibi.kb_record) nor how the hook reads the call input (kibi.host.hook_inputs).