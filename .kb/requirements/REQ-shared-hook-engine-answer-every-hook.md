---
title: The shared hook engine must answer every hook event with an advisory allow, including a direct…
status: open
firmness: default
origin:
  kind: agent
  recorded_at: '2026-12-23T00:15:56.543Z'
rationale: Kibi hooks warn the agent during work and only the commit gate blocks, so sessions can run unattended.
semantic_text: The shared hook engine must answer every hook event with an advisory allow, including a direct edit under .kb/ and a failure of its own session state.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 2bb77c87257648af5bd82172c8c3082edaaf574bb7ff8880f41f0e7a030d10c7
semantic_inventory:
  - claim_key: CLAIM-4A2DC4748BFC21AA
    claim_text: The shared hook engine must answer every hook event with an advisory allow, including a direct edit under .kb/ and a failure of its own session state
    role: normative
    status: missing
    span:
      start: 0
      end: 149
    subjects:
      - kibi.agent_core.hook_engine
logic_claims:
  - CLAIM-4A2DC4748BFC21AA
id: REQ-shared-hook-engine-answer-every-hook
type: req
---
The shared hook engine must answer every hook event with an advisory allow, including a direct edit under .kb/ and a failure of its own session state.

## Context

Kibi hooks warn the agent during work and only the commit gate blocks, so sessions can run unattended.
