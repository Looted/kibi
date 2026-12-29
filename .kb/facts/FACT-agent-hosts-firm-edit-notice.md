---
title: 'Host decision guard: a firm-requirement edit is recorded, and assumed when it breaks the rule'
status: active
fact_kind: property_value
subject_key: kibi.agent_hosts_decision_guard
property_key: firm_edit_notice
operator: eq
value_type: bool
value_bool: true
claim_key: CLAIM-4E792F86FA9367BF
claim_text: Before an edit changes code that implements a current firm requirement, the Codex, Cursor and ZCode pre-edit hooks must tell the agent, once per requirement per session, to record its verdict with kb_review_firm_edit and, if the edit breaks the rule, to record the edit as an assumption for the person to settle before the pull request
text_ref: REQ-agent-hosts-firm-edit-ask
tags:
  - strict-modeling
  - lane:strict
  - fact:property_value
  - provenance:req-agent-hosts-decision-guard
origin:
  kind: agent
  recorded_at: '2026-10-14T17:46:14.767Z'
id: FACT-agent-hosts-firm-edit-notice
type: fact
---
Before an edit changes code that implements a current firm requirement, the Codex, Cursor and ZCode pre-edit hooks must tell the agent, once per requirement per session, to record its verdict with kb_review_firm_edit and, if the edit breaks the rule, to record the edit as an assumption for the person to settle before the pull request.

## Context

Restated with its requirement, as the person approved on the wording card of 2026-12-25.
