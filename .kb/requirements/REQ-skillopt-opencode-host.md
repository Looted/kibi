---
title: SkillOpt campaigns may run on the OpenCode CLI against an OpenAI-compatible endpoint as an opt-in host
status: closed
priority: should
required_evidence: tested
tags:
  - skillopt
  - opencode
  - evaluation
  - host
semantic_text: When the operator selects the opencode host, SkillOpt preflight, the model canaries, the revise optimizer step and target cells must run through the OpenCode CLI against the configured OpenAI-compatible endpoint, with Codex remaining the default host. An OpenCode target cell must expose only the evaluator broker as its MCP server and must have no shell or web tools. It must allow file tools only inside its workspace and must deny the private KB, private evaluator roots, the artifact root and the operator home. It must use a private config directory and home. The revise step must run with no tools and no MCP server. Its event stream, including host tool output and token usage, must be converted into Codex-shaped events so evidence replay, leak scans and scoring stay unchanged.
origin:
  kind: agent
  ref: 'Operator request 2026-12-08: OpenCode as a third SkillOpt host'
  approved_by: maintainer
  recorded_at: '2026-12-08T21:34:32.450Z'
rationale: The operator asked to run SkillOpt target cells and the revise step on OpenCode against a self-hosted Qwen model.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 6a6c65312dc01bfcad58baeecaf5e484e14e0300425390d92f0032334d360d6e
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
  - claim_key: CLAIM-BD8CC401CBD618D9
    claim_text: An OpenCode target cell must expose only the evaluator broker as its MCP server and must have no shell or web tools
    role: normative
    status: modeled
    span:
      start: 252
      end: 367
  - claim_key: CLAIM-929FB7030A9B7210
    claim_text: It must allow file tools only inside its workspace and must deny the private KB, private evaluator roots, the artifact root and the operator home
    role: normative
    status: modeled
    span:
      start: 369
      end: 514
  - claim_key: CLAIM-3AE7CB30FE42D3B9
    claim_text: It must use a private config directory and home
    role: normative
    status: modeled
    span:
      start: 516
      end: 563
  - claim_key: CLAIM-EB68B176E64BF928
    claim_text: The revise step must run with no tools and no MCP server
    role: normative
    status: modeled
    span:
      start: 565
      end: 621
  - claim_key: CLAIM-CC477E7DDC65755F
    claim_text: Its event stream, including host tool output and token usage, must be converted into Codex-shaped events so evidence replay, leak scans and scoring stay unchanged
    role: normative
    status: modeled
    span:
      start: 623
      end: 785
logic_claims:
  - CLAIM-CD68AA212249EC0A
  - CLAIM-B592EC670D9B92D2
  - CLAIM-BD8CC401CBD618D9
  - CLAIM-929FB7030A9B7210
  - CLAIM-3AE7CB30FE42D3B9
  - CLAIM-EB68B176E64BF928
  - CLAIM-CC477E7DDC65755F
id: REQ-skillopt-opencode-host
type: req
---
When the operator selects the opencode host, SkillOpt preflight, the model canaries, the revise optimizer step and target cells must run through the OpenCode CLI against the configured OpenAI-compatible endpoint, with Codex remaining the default host. An OpenCode target cell must expose only the evaluator broker as its MCP server and must have no shell or web tools. It must allow file tools only inside its workspace and must deny the private KB, private evaluator roots, the artifact root and the operator home. It must use a private config directory and home. The revise step must run with no tools and no MCP server. Its event stream, including host tool output and token usage, must be converted into Codex-shaped events so evidence replay, leak scans and scoring stay unchanged.

The OpenCode host reuses the Codex optimizer prompts, format repair and accepted-output persistence. The provider id is a separate setting because model ids cannot contain a slash; zero prices are the documented form for a self-hosted model.

## Context

The operator asked to run SkillOpt target cells and the revise step on OpenCode against a self-hosted Qwen model.

## Source

> Operator request 2026-12-08: OpenCode as a third SkillOpt host
