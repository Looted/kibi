---
title: The held-out command runs a skill's held-out cohort on any selected SkillOpt host with the shared guards
status: open
priority: should
required_evidence: tested
tags:
  - skillopt
  - held-out
  - evaluation
  - host
semantic_text: With any registered SkillOpt host selected, the held-out command must run the skill's held-out cohort on that host through the shared reservation, execution lease, completeness check and terminal receipt. It must record the host, its CLI version and the cells it ran. It must refuse an artifact root already bound to another host or CLI version before any cell runs.
rationale: The held-out check ran only through the Codex route, so a candidate could not be gated on claude-code or opencode. The route now dispatches its cells through the host registry and keeps the legacy guards, so every host gets the check the Codex route always had.
origin:
  kind: agent
  ref: 'Held-out check on every SkillOpt host: the held-out cohort ran only through the Codex route, so a claude-code or opencode run could not be gated. Statement approved as written on 2026-12-10: "Approve both as written".'
  approved_by: maintainer
  recorded_at: '2026-12-10T21:11:02.943Z'
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: ba86b03114630381ad8785e0f16b5f282823a271ea106f09b46621ce24592840
semantic_inventory:
  - claim_key: CLAIM-CB27A138CF5B70C5
    claim_text: With any registered SkillOpt host selected, the held-out command must run the skill's held-out cohort on that host through the shared reservation, execution lease, completeness check and terminal receipt
    role: normative
    status: modeled
    span:
      start: 0
      end: 203
  - claim_key: CLAIM-B6221A27C3B6116F
    claim_text: It must record the host, its CLI version and the cells it ran
    role: normative
    status: modeled
    span:
      start: 205
      end: 266
  - claim_key: CLAIM-E17710D1285AA6A0
    claim_text: It must refuse an artifact root already bound to another host or CLI version before any cell runs
    role: normative
    status: modeled
    span:
      start: 268
      end: 365
logic_claims:
  - CLAIM-CB27A138CF5B70C5
  - CLAIM-B6221A27C3B6116F
  - CLAIM-E17710D1285AA6A0
id: REQ-skillopt-held-out-host-neutral
type: req
---
With any registered SkillOpt host selected, the held-out command must run the skill's held-out cohort on that host through the shared reservation, execution lease, completeness check and terminal receipt. It must record the host, its CLI version and the cells it ran. It must refuse an artifact root already bound to another host or CLI version before any cell runs.

## Context

The held-out check ran only through the Codex route, so a candidate could not be gated on claude-code or opencode. The route now dispatches its cells through the host registry and keeps the legacy guards, so every host gets the check the Codex route always had.

## Source

> Held-out check on every SkillOpt host: the held-out cohort ran only through the Codex route, so a claude-code or opencode run could not be gated. Statement approved as written on 2026-12-10: "Approve both as written".
