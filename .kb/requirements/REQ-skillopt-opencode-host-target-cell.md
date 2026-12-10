---
title: An OpenCode target cell and the revise step expose only the tools their role needs
status: open
priority: should
required_evidence: tested
tags:
  - skillopt
  - opencode
  - evaluation
  - host
semantic_text: An OpenCode target cell must expose only the evaluator broker as its MCP server and must have no shell or web tools. It must allow file tools only inside its workspace and must deny the private KB, private evaluator roots, the artifact root and the operator home. It must use a private config directory and home. The revise step must run with no tools and no MCP server.
rationale: An OpenCode cell runs the model under evaluation, so a shell, a web tool or a readable private root would let it reach the answers or the operator's machine; the revise optimizer only reads a prompt, so it gets no tool and no Kibi server. The operator asked for both to be confined.
origin:
  kind: agent
  ref: 'Operator request 2026-12-08: OpenCode as a third SkillOpt host. Split from REQ-skillopt-opencode-host by behavior after the broad-fanout review diagnostic on that requirement. Statement approved as written on 2026-12-10: "Approve all three".'
  approved_by: maintainer
  recorded_at: '2026-12-10T20:29:46.712Z'
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 95972615b8ea311c43db18e7d67919d2c35730179dd8d7722bb0cf59a4b8c4d3
semantic_inventory:
  - claim_key: CLAIM-BD8CC401CBD618D9
    claim_text: An OpenCode target cell must expose only the evaluator broker as its MCP server and must have no shell or web tools
    role: normative
    status: modeled
    span:
      start: 0
      end: 115
  - claim_key: CLAIM-929FB7030A9B7210
    claim_text: It must allow file tools only inside its workspace and must deny the private KB, private evaluator roots, the artifact root and the operator home
    role: normative
    status: modeled
    span:
      start: 117
      end: 262
  - claim_key: CLAIM-3AE7CB30FE42D3B9
    claim_text: It must use a private config directory and home
    role: normative
    status: modeled
    span:
      start: 264
      end: 311
  - claim_key: CLAIM-EB68B176E64BF928
    claim_text: The revise step must run with no tools and no MCP server
    role: normative
    status: modeled
    span:
      start: 313
      end: 369
logic_claims:
  - CLAIM-BD8CC401CBD618D9
  - CLAIM-929FB7030A9B7210
  - CLAIM-3AE7CB30FE42D3B9
  - CLAIM-EB68B176E64BF928
id: REQ-skillopt-opencode-host-target-cell
type: req
---
An OpenCode target cell must expose only the evaluator broker as its MCP server and must have no shell or web tools. It must allow file tools only inside its workspace and must deny the private KB, private evaluator roots, the artifact root and the operator home. It must use a private config directory and home. The revise step must run with no tools and no MCP server.

## Context

An OpenCode cell runs the model under evaluation, so a shell, a web tool or a readable private root would let it reach the answers or the operator's machine; the revise optimizer only reads a prompt, so it gets no tool and no Kibi server. The operator asked for both to be confined.

## Why this changed

The parent mixed what the OpenCode host exposes to a model (the target cell's broker, file tools and private config, and the revise step's empty tool set) with host routing and event conversion. Both confinements come from the same host config and permissions and one test observes them together, so they are one requirement.

## Source

> Operator request 2026-12-08: OpenCode as a third SkillOpt host. Split from REQ-skillopt-opencode-host by behavior after the broad-fanout review diagnostic on that requirement. Statement approved as written on 2026-12-10: "Approve all three".
