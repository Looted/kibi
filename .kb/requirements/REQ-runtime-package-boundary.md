---
title: The shared runtime and the MCP server keep the CLI package boundary
status: open
priority: must
firmness: default
tags:
  - architecture
  - runtime
  - publishing
origin:
  kind: agent
  ref: 'ADR-runtime-layered-ownership. Maintainer decision, 2026-12-23, on the listed rule wordings: "Approve all as listed".'
  approved_by: maintainer
  recorded_at: '2026-12-23T07:55:19.247Z'
rationale: The MCP server must install without the CLI package, and CLI command code must not spread into the shared runtime (ADR-runtime-layered-ownership).
semantic_text: Source files of @getkibi/runtime must not import CLI command modules, and @getkibi/mcp must not declare or import @getkibi/cli.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: ba28ac96a7dd2e4bef3ec45fc2e46d5d562bee884e445f387744c136d6f37734
semantic_inventory:
  - claim_key: CLAIM-77D8BB159D60BF49
    claim_text: Source files of @getkibi/runtime must not import CLI command modules, and @getkibi/mcp must not declare or import @getkibi/cli
    role: normative
    status: modeled
    span:
      start: 0
      end: 126
    subjects:
      - kibi.runtime.package_boundary
logic_claims:
  - CLAIM-77D8BB159D60BF49
id: REQ-runtime-package-boundary
type: req
approved_by: maintainer
required_evidence: tested
---
Source files of @getkibi/runtime must not import CLI command modules, and @getkibi/mcp must not declare or import @getkibi/cli.

## Context

The MCP server must install without the CLI package, and CLI command code must not spread into the shared runtime (ADR-runtime-layered-ownership).

## Source

> ADR-runtime-layered-ownership. Maintainer decision, 2026-12-23, on the listed rule wordings: "Approve all as listed".
