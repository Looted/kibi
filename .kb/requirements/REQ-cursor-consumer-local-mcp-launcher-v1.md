---
title: Cursor Plugin Resolves and Runs the Consumer-Local MCP
status: open
tags:
  - kibi
  - cursor
  - plugin
  - mcp
  - consumer-local
  - launcher
owner: cursor-team
priority: must
semantic_text: 'The published Cursor plugin must resolve and execute the consumer project''s project-local @getkibi/mcp package (or a kibi-mcp package installed before the move to the @getkibi scope) without downloading packages or using a global or plugin-local runtime. It must resolve the consumer workspace in deterministic order: explicit workspace argument, WORKSPACE_FOLDER_PATHS, KIBI_WORKSPACE, CURSOR_WORKSPACE, then cwd only when cwd demonstrably contains a project-local Kibi MCP package; unresolved placeholders are invalid and ambiguous multiple usable roots fail clearly. The launcher must resolve that package through consumer-scoped Node package semantics including exports-restricted and pnpm-style layouts, and reject packages outside consumer scope unless active package-manager semantics authorize it. It must spawn the declared kibi-mcp bin with the consumer workspace as cwd and KIBI_MCP_ATTACH_ROOT, preserve stdio, and propagate child exit codes and termination signals. A missing project-local Kibi MCP package must produce a concise actionable error.'
logic_claims:
  - CLAIM-9B4656CA7057BC0F
  - CLAIM-C22CE3217B9A1939
  - CLAIM-8B2BC645AFDF85B0
  - CLAIM-F6933F1B7E462C96
  - CLAIM-5130BC418E70D1BC
  - CLAIM-2A779317B7AA7643
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 994fe2152531346e12427a253b9fcbf4430b0e1f8e16229ab658ecf472aede9e
semantic_inventory:
  - claim_key: CLAIM-9B4656CA7057BC0F
    claim_text: The published Cursor plugin must resolve and execute the consumer project's project-local @getkibi/mcp package (or a kibi-mcp package installed before the move to the @getkibi scope) without downloading packages or using a global or plugin-local runtime
    role: normative
    status: modeled
    span:
      start: 0
      end: 253
  - claim_key: CLAIM-C22CE3217B9A1939
    claim_text: 'It must resolve the consumer workspace in deterministic order: explicit workspace argument, WORKSPACE_FOLDER_PATHS, KIBI_WORKSPACE, CURSOR_WORKSPACE, then cwd only when cwd demonstrably contains a project-local Kibi MCP package'
    role: normative
    status: modeled
    span:
      start: 255
      end: 482
  - claim_key: CLAIM-8B2BC645AFDF85B0
    claim_text: unresolved placeholders are invalid and ambiguous multiple usable roots fail clearly
    role: normative
    status: modeled
    span:
      start: 484
      end: 568
  - claim_key: CLAIM-F6933F1B7E462C96
    claim_text: The launcher must resolve that package through consumer-scoped Node package semantics including exports-restricted and pnpm-style layouts, and reject packages outside consumer scope unless active package-manager semantics authorize it
    role: exception
    status: modeled
    span:
      start: 570
      end: 804
  - claim_key: CLAIM-5130BC418E70D1BC
    claim_text: It must spawn the declared kibi-mcp bin with the consumer workspace as cwd and KIBI_MCP_ATTACH_ROOT, preserve stdio, and propagate child exit codes and termination signals
    role: normative
    status: modeled
    span:
      start: 806
      end: 977
  - claim_key: CLAIM-2A779317B7AA7643
    claim_text: A missing project-local Kibi MCP package must produce a concise actionable error
    role: normative
    status: modeled
    span:
      start: 979
      end: 1059
id: REQ-cursor-consumer-local-mcp-launcher-v1
type: req
semantic_clauses:
  - The published Cursor plugin must resolve and execute the consumer project's project-local @getkibi/mcp package (or a kibi-mcp package installed before the move to the @getkibi scope) without downloading packages or using a global or plugin-local runtime
  - 'It must resolve the consumer workspace in deterministic order: explicit workspace argument, WORKSPACE_FOLDER_PATHS, KIBI_WORKSPACE, CURSOR_WORKSPACE, then cwd only when cwd demonstrably contains a project-local Kibi MCP package'
  - unresolved placeholders are invalid and ambiguous multiple usable roots fail clearly
  - The launcher must resolve that package through consumer-scoped Node package semantics including exports-restricted and pnpm-style layouts, and reject packages outside consumer scope unless active package-manager semantics authorize it
  - It must spawn the declared kibi-mcp bin with the consumer workspace as cwd and KIBI_MCP_ATTACH_ROOT, preserve stdio, and propagate child exit codes and termination signals
  - A missing project-local Kibi MCP package must produce a concise actionable error
origin:
  kind: migration
  ref: 'kibi migrate v5->v6 Firmness relabelled to default until reviewed. Maintainer decision, 2026-11-03, approving the requirements audit fixes (exact bundled skill sets, the kibi-provable-code skill requirement, requirement body cleanup, firmness relabelling and neutral origin references): "Yes, do both suggested." Maintainer decision, 2026-11-11, approving the entity context recovered from history in the KB gold-standard review (context batch 5): "Ok"'
  recorded_at: '2026-10-04T01:17:15.284Z'
firmness: default
required_evidence: tested
---
The published Cursor plugin must resolve and execute the consumer project's project-local @getkibi/mcp package (or a kibi-mcp package installed before the move to the @getkibi scope) without downloading packages or using a global or plugin-local runtime. It must resolve the consumer workspace in deterministic order: explicit workspace argument, WORKSPACE_FOLDER_PATHS, KIBI_WORKSPACE, CURSOR_WORKSPACE, then cwd only when cwd demonstrably contains a project-local Kibi MCP package; unresolved placeholders are invalid and ambiguous multiple usable roots fail clearly. The launcher must resolve that package through consumer-scoped Node package semantics including exports-restricted and pnpm-style layouts, and reject packages outside consumer scope unless active package-manager semantics authorize it. It must spawn the declared kibi-mcp bin with the consumer workspace as cwd and KIBI_MCP_ATTACH_ROOT, preserve stdio, and propagate child exit codes and termination signals. A missing project-local Kibi MCP package must produce a concise actionable error.

## Why
Cursor users had to add a separate project MCP configuration. The launcher starts the `kibi-mcp` installed in the opened project and never downloads or falls back to a global runtime, so the project's pinned version is always the one that runs. Source: Changeset "friendly-cursors-launch".
