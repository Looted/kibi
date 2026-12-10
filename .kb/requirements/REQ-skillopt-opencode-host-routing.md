---
title: With the opencode host selected, SkillOpt preflight, canaries, revise step and target cells run on OpenCode
status: open
priority: should
required_evidence: tested
tags:
  - skillopt
  - opencode
  - evaluation
  - host
semantic_text: When the operator selects the opencode host, SkillOpt preflight, the model canaries, the revise optimizer step and target cells must run through the OpenCode CLI against the configured OpenAI-compatible endpoint, with Codex remaining the default host.
rationale: The operator asked to run SkillOpt target cells and the revise step on OpenCode against a self-hosted Qwen model, while Codex stays the default host.
origin:
  kind: agent
  ref: 'Operator request 2026-12-08: OpenCode as a third SkillOpt host. Split from REQ-skillopt-opencode-host by behavior after the broad-fanout review diagnostic on that requirement. Statement approved as written on 2026-12-10: "Approve all three".'
  approved_by: maintainer
  recorded_at: '2026-12-10T20:29:44.835Z'
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: e6ffa0efa0fd001d76c4d01bad666b33608f23248b8d52a53fd4073c854b1337
semantic_inventory:
  - claim_key: CLAIM-CD68AA212249EC0A
    claim_text: When the operator selects the opencode host, SkillOpt preflight, the model canaries, the revise optimizer step
    role: condition
    status: modeled
    span:
      start: 0
      end: 110
  - claim_key: CLAIM-B592EC670D9B92D2
    claim_text: target cells must run through the OpenCode CLI against the configured OpenAI-compatible endpoint, with Codex remaining the default host
    role: normative
    status: modeled
    span:
      start: 115
      end: 250
logic_claims:
  - CLAIM-CD68AA212249EC0A
  - CLAIM-B592EC670D9B92D2
id: REQ-skillopt-opencode-host-routing
type: req
---
When the operator selects the opencode host, SkillOpt preflight, the model canaries, the revise optimizer step and target cells must run through the OpenCode CLI against the configured OpenAI-compatible endpoint, with Codex remaining the default host.

## Context

The operator asked to run SkillOpt target cells and the revise step on OpenCode against a self-hosted Qwen model, while Codex stays the default host.

## Why this changed

The parent mixed host routing, target-cell isolation, the revise step and event conversion, which different tests observe. Routing is what the campaign dependencies, preflight and canary decide once a host is selected, so it is its own requirement.

## Source

> Operator request 2026-12-08: OpenCode as a third SkillOpt host. Split from REQ-skillopt-opencode-host by behavior after the broad-fanout review diagnostic on that requirement. Statement approved as written on 2026-12-10: "Approve all three".
