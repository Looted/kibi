---
title: Held-out tasks are reachable only through the held-out command
status: open
priority: should
required_evidence: tested
tags:
  - skillopt
  - held-out
  - evaluation
  - host
semantic_text: The evaluate, confirm and revise commands must not materialize or run held-out tasks. A held-out result must not be accepted as revise feedback.
rationale: Held-out tasks only gate a finished candidate; if the optimizer or a development command could reach them the gate would measure what was tuned against. The held-out command is the one place they are materialized and its records are not feedback.
origin:
  kind: agent
  ref: 'Held-out check on every SkillOpt host: the held-out cohort ran only through the Codex route, so a claude-code or opencode run could not be gated. Statement approved as written on 2026-12-10: "Approve both as written".'
  approved_by: maintainer
  recorded_at: '2026-12-10T21:11:05.464Z'
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: d887ab2a502a3a04ca651313b6f28c2448b8632cb8e447570d33a9d43b2797c2
semantic_inventory:
  - claim_key: CLAIM-556E108A8A69CF53
    claim_text: The evaluate, confirm and revise commands must not materialize or run held-out tasks
    role: normative
    status: modeled
    span:
      start: 0
      end: 84
  - claim_key: CLAIM-D6869A902B1555AE
    claim_text: A held-out result must not be accepted as revise feedback
    role: normative
    status: modeled
    span:
      start: 86
      end: 143
logic_claims:
  - CLAIM-556E108A8A69CF53
  - CLAIM-D6869A902B1555AE
id: REQ-skillopt-held-out-isolation
type: req
---
The evaluate, confirm and revise commands must not materialize or run held-out tasks. A held-out result must not be accepted as revise feedback.

## Context

Held-out tasks only gate a finished candidate; if the optimizer or a development command could reach them the gate would measure what was tuned against. The held-out command is the one place they are materialized and its records are not feedback.

## Source

> Held-out check on every SkillOpt host: the held-out cohort ran only through the Codex route, so a claude-code or opencode run could not be gated. Statement approved as written on 2026-12-10: "Approve both as written".
