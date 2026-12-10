---
title: The OpenCode revise step runs with no tools and no MCP server
status: closed
priority: should
required_evidence: tested
tags:
  - skillopt
  - opencode
  - evaluation
  - host
semantic_text: The revise step must run with no tools and no MCP server.
rationale: The revise optimizer only reads a prompt and answers with a body, so it needs no tool and no Kibi server; the operator asked for it to run on OpenCode as well.
origin:
  kind: agent
  ref: 'Operator request 2026-12-08: OpenCode as a third SkillOpt host. Maintainer request 2026-12-10: split REQ-skillopt-opencode-host by behavior to clear its broad-fanout finding.'
  recorded_at: '2026-12-10T18:30:41.263Z'
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 87fd7156f31b57e08a741c3370011be8fb6a2a9c424b13ca2750d42fb6e1c200
semantic_inventory:
  - claim_key: CLAIM-EB68B176E64BF928
    claim_text: The revise step must run with no tools and no MCP server
    role: normative
    status: modeled
    span:
      start: 0
      end: 56
logic_claims:
  - CLAIM-EB68B176E64BF928
id: REQ-skillopt-opencode-host-revise-step
type: req
---
The revise step must run with no tools and no MCP server.

## Context

The revise optimizer only reads a prompt and answers with a body, so it needs no tool and no Kibi server; the operator asked for it to run on OpenCode as well.

## Why this changed

The parent mixed the revise step with target-cell isolation, host routing and event conversion. The revise step is decided by its own function and observed by its own run, so it is its own requirement.

## Source

> Operator request 2026-12-08: OpenCode as a third SkillOpt host
