---
title: Reusable Consumer-Local Plugin Launcher Resolution and Execution
status: open
priority: must
tags:
  - kibi
  - ontology
  - launcher
  - consumer-local
  - plugin
  - predicates
semantic_text: 'A published Cursor plugin shall resolve and run only the @getkibi/mcp package (or a kibi-mcp package installed before the move to the @getkibi scope) installed in the consumer project, without downloading packages or consulting global or plugin-local runtimes. The launcher must resolve the consumer workspace by trying these named sources first in order: explicit workspace argument, WORKSPACE_FOLDER_PATHS, KIBI_WORKSPACE, CURSOR_WORKSPACE, then cwd only when cwd contains a project-local Kibi MCP package. The launcher shall reject unresolved placeholders and ambiguous sets of multiple usable workspace roots with a clear error. The launcher shall resolve that package through consumer-scoped Node package semantics, including exports-restricted and pnpm-style layouts, and shall reject packages outside consumer scope unless active package-manager semantics authorize them. The launcher shall spawn the declared kibi-mcp bin with the consumer workspace as cwd and KIBI_MCP_ATTACH_ROOT, preserve stdio, and propagate child exit codes and termination signals. When the project-local Kibi MCP package is missing, the launcher shall report a concise actionable error outcome.'
semantic_clauses:
  - A published Cursor plugin shall resolve and run only the @getkibi/mcp package (or a kibi-mcp package installed before the move to the @getkibi scope) installed in the consumer project, without downloading packages or consulting global or plugin-local runtimes
  - 'The launcher must resolve the consumer workspace by trying these named sources first in order: explicit workspace argument, WORKSPACE_FOLDER_PATHS, KIBI_WORKSPACE, CURSOR_WORKSPACE, then cwd only when cwd contains a project-local Kibi MCP package'
  - The launcher shall reject unresolved placeholders and ambiguous sets of multiple usable workspace roots with a clear error
  - The launcher shall resolve that package through consumer-scoped Node package semantics, including exports-restricted and pnpm-style layouts, and shall reject packages outside consumer scope unless active package-manager semantics authorize them
  - The launcher shall spawn the declared kibi-mcp bin with the consumer workspace as cwd and KIBI_MCP_ATTACH_ROOT, preserve stdio, and propagate child exit codes and termination signals
  - When the project-local Kibi MCP package is missing, the launcher shall report a concise actionable error outcome
logic_claims:
  - CLAIM-C1C7024B15503BD1
  - CLAIM-114D376071AB1E7A
  - CLAIM-220282AF6C04F1A1
  - CLAIM-14BB77756C571429
  - CLAIM-7FC5AE5CD7329DDD
  - CLAIM-C2EA6AE3285F69B7
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: f7aa60cd2316bb73434972869b0bbc4f96921ed25f617814f8ea2ab90932b425
semantic_inventory:
  - claim_key: CLAIM-C1C7024B15503BD1
    claim_text: A published Cursor plugin shall resolve and run only the @getkibi/mcp package (or a kibi-mcp package installed before the move to the @getkibi scope) installed in the consumer project, without downloading packages or consulting global or plugin-local runtimes
    role: normative
    status: modeled
    span:
      start: 0
      end: 259
  - claim_key: CLAIM-114D376071AB1E7A
    claim_text: 'The launcher must resolve the consumer workspace by trying these named sources first in order: explicit workspace argument, WORKSPACE_FOLDER_PATHS, KIBI_WORKSPACE, CURSOR_WORKSPACE, then cwd only when cwd contains a project-local Kibi MCP package'
    role: normative
    status: modeled
    span:
      start: 261
      end: 507
  - claim_key: CLAIM-220282AF6C04F1A1
    claim_text: The launcher shall reject unresolved placeholders and ambiguous sets of multiple usable workspace roots with a clear error
    role: normative
    status: modeled
    span:
      start: 509
      end: 631
  - claim_key: CLAIM-14BB77756C571429
    claim_text: The launcher shall resolve that package through consumer-scoped Node package semantics, including exports-restricted and pnpm-style layouts, and shall reject packages outside consumer scope unless active package-manager semantics authorize them
    role: exception
    status: modeled
    span:
      start: 633
      end: 877
  - claim_key: CLAIM-7FC5AE5CD7329DDD
    claim_text: The launcher shall spawn the declared kibi-mcp bin with the consumer workspace as cwd and KIBI_MCP_ATTACH_ROOT, preserve stdio, and propagate child exit codes and termination signals
    role: normative
    status: modeled
    span:
      start: 879
      end: 1061
  - claim_key: CLAIM-C2EA6AE3285F69B7
    claim_text: When the project-local Kibi MCP package is missing, the launcher shall report a concise actionable error outcome
    role: condition
    status: modeled
    span:
      start: 1063
      end: 1175
id: REQ-kibi-consumer-local-plugin-launcher-ontology-v1
type: req
origin:
  kind: migration
  ref: 'kibi migrate v5->v6 Firmness relabelled to default until reviewed. Maintainer decision, 2026-11-03, approving the requirements audit fixes (exact bundled skill sets, the kibi-provable-code skill requirement, requirement body cleanup, firmness relabelling and neutral origin references): "Yes, do both suggested." Maintainer decision, 2026-11-11, approving the entity context recovered from history in the KB gold-standard review (context batch 5): "Ok"'
  recorded_at: '2026-10-04T01:17:15.284Z'
firmness: default
required_evidence: tested
---
A published Cursor plugin shall resolve and run only the @getkibi/mcp package (or a kibi-mcp package installed before the move to the @getkibi scope) installed in the consumer project, without downloading packages or consulting global or plugin-local runtimes. The launcher must resolve the consumer workspace by trying these named sources first in order: explicit workspace argument, WORKSPACE_FOLDER_PATHS, KIBI_WORKSPACE, CURSOR_WORKSPACE, then cwd only when cwd contains a project-local Kibi MCP package. The launcher shall reject unresolved placeholders and ambiguous sets of multiple usable workspace roots with a clear error. The launcher shall resolve that package through consumer-scoped Node package semantics, including exports-restricted and pnpm-style layouts, and shall reject packages outside consumer scope unless active package-manager semantics authorize them. The launcher shall spawn the declared kibi-mcp bin with the consumer workspace as cwd and KIBI_MCP_ATTACH_ROOT, preserve stdio, and propagate child exit codes and termination signals. When the project-local Kibi MCP package is missing, the launcher shall report a concise actionable error outcome.

## Why
This models the Cursor launcher with five reusable launcher predicates, so other host launchers can be described with the same vocabulary. Source: Changeset "launcher-predicate-catalog", Aug 21.
