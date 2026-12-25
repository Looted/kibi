---
title: The dsh plugin adds Kibi context, reminds once and never blocks
status: open
priority: must
required_evidence: tested
semantic_text: In a knowledge base that the installed Kibi can read the dsh plugin must add Kibi context to prompts and tool results. The dsh plugin must remind an agent at most once per session before a turn ends. The dsh plugin must never deny a tool call or reject a step.
rationale: 'Only the commit gate blocks: Kibi hooks warn during work. AGENTS.md requires each feature to work in every agent host Kibi supports, and DeepSeek Harness gets Kibi through a plugin of its own.'
tags:
  - dsh
  - agent-hosts
origin:
  kind: agent
  ref: 'Decision by Piotr Franczyk on 2026-12-25: chose "Both now" on the question "Build native Kibi packages for Pi and DeepSeek Harness now?". It approves building the package; the wording is the agent''s. Maintainer decision, 2026-12-25, choosing "Approve all as worded" on the question "Approve the 15 new requirement statements for the new harness support?".'
  approved_by: maintainer
  recorded_at: '2026-12-25T04:46:08.889Z'
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: aa09896407810d9b1dd0a274883c14fe7523ee2f5f8fcb5038a2dab372bd9eee
semantic_inventory:
  - claim_key: CLAIM-C73E1748B8FBF72A
    claim_text: In a knowledge base that the installed Kibi can read the dsh plugin must add Kibi context to prompts and tool results
    role: normative
    status: modeled
    span:
      start: 0
      end: 117
  - claim_key: CLAIM-67FAC05C2F2A5896
    claim_text: The dsh plugin must remind an agent at most once per session before a turn ends
    role: normative
    status: modeled
    span:
      start: 119
      end: 198
  - claim_key: CLAIM-FA375417802261E2
    claim_text: The dsh plugin must never deny a tool call or reject a step
    role: normative
    status: modeled
    span:
      start: 200
      end: 259
logic_claims:
  - CLAIM-C73E1748B8FBF72A
  - CLAIM-67FAC05C2F2A5896
  - CLAIM-FA375417802261E2
id: REQ-dsh-hooks-advise-only
type: req
approved_by: maintainer
---
In a knowledge base that the installed Kibi can read the dsh plugin must add Kibi context to prompts and tool results. The dsh plugin must remind an agent at most once per session before a turn ends. The dsh plugin must never deny a tool call or reject a step.

## Why

Only the commit gate blocks: Kibi hooks warn during work. AGENTS.md requires each feature to work in every agent host Kibi supports, and DeepSeek Harness gets Kibi through a plugin of its own.

## Source

> Decision by Piotr Franczyk on 2026-12-25: chose "Both now" on the question "Build native Kibi packages for Pi and DeepSeek Harness now?". It approves building the package; the wording is the agent's. Maintainer decision, 2026-12-25, choosing "Approve all as worded" on the question "Approve the 15 new requirement statements for the new harness support?".
