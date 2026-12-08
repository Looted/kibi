---
title: kibi-cli, kibi-mcp and kibi-runtime do not depend on Jev
status: open
priority: must
firmness: default
semantic_text: The @getkibi/cli package dependencies shall exclude @getkibi/plugin-jev and kibi-plugin-jev. The @getkibi/mcp package dependencies shall exclude @getkibi/plugin-jev and kibi-plugin-jev. The @getkibi/runtime package dependencies shall exclude @getkibi/plugin-jev and kibi-plugin-jev.
semantic_clauses:
  - The @getkibi/cli package dependencies shall exclude @getkibi/plugin-jev and kibi-plugin-jev.
  - The @getkibi/mcp package dependencies shall exclude @getkibi/plugin-jev and kibi-plugin-jev.
  - The @getkibi/runtime package dependencies shall exclude @getkibi/plugin-jev and kibi-plugin-jev.
tags:
  - proof
origin:
  kind: agent
  ref: 'Maintainer decision, 2026-10-27, approving requirement rewrites and splits that let structural claims be proved: "Please work towards full proof." Restated 2026-10-28: "Can we do more than 7? Kibi doesn''t have a UI, so it should be possible to proove more?" Firmness relabelled to default until reviewed. Maintainer decision, 2026-11-03, approving the requirements audit fixes (exact bundled skill sets, the kibi-provable-code skill requirement, requirement body cleanup, firmness relabelling and neutral origin references): "Yes, do both suggested."'
  approved_by: maintainer
  recorded_at: '2026-10-28T10:17:36.316Z'
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 48535b79764c4be4537a6e81e91c04714d334990421cc4a1ce967cea2dc37d3c
semantic_inventory:
  - claim_key: CLAIM-D632C7147C224AEF
    claim_text: The @getkibi/cli package dependencies shall exclude @getkibi/plugin-jev and kibi-plugin-jev
    role: normative
    status: modeled
    span:
      start: 0
      end: 91
  - claim_key: CLAIM-5CC41EBE6E61B65D
    claim_text: The @getkibi/mcp package dependencies shall exclude @getkibi/plugin-jev and kibi-plugin-jev
    role: normative
    status: modeled
    span:
      start: 93
      end: 184
  - claim_key: CLAIM-891CC472FB7C6B8F
    claim_text: The @getkibi/runtime package dependencies shall exclude @getkibi/plugin-jev and kibi-plugin-jev
    role: normative
    status: modeled
    span:
      start: 186
      end: 281
logic_claims:
  - CLAIM-D632C7147C224AEF
  - CLAIM-5CC41EBE6E61B65D
  - CLAIM-891CC472FB7C6B8F
id: REQ-capability-plugin-jev-optional-dependency
type: req
required_evidence: tested
---
The @getkibi/cli package dependencies shall exclude @getkibi/plugin-jev and kibi-plugin-jev. The @getkibi/mcp package dependencies shall exclude @getkibi/plugin-jev and kibi-plugin-jev. The @getkibi/runtime package dependencies shall exclude @getkibi/plugin-jev and kibi-plugin-jev.

## Context

REQ-capability-plugin-observable-behavior-v1 says optional Jev must be absent from the default CLI, MCP and runtime dependency graphs. The first step of that graph is each package's own dependencies in its package.json; this requirement states that step for kibi-cli, kibi-mcp and kibi-runtime so it is proved against the manifests. Transitive absence stays tested there.

## Source

Maintainer decision, 2026-10-27, approving requirement rewrites and splits that let structural claims be proved: "Please work towards full proof." Restated 2026-10-28: "Can we do more than 7? Kibi doesn't have a UI, so it should be possible to proove more?"
