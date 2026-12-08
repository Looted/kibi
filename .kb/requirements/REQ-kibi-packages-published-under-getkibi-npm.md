---
title: Kibi packages are published under the @getkibi npm scope
status: open
firmness: firm
origin:
  kind: human
  ref: 'Maintainer decision, 2026-12-08: "Approve as written" (on recording the @getkibi scope move as a requirement, worded as stated)'
  recorded_at: '2026-12-08T17:39:12.768Z'
rationale: Projects installed before the move keep working through npm update while they move to the @getkibi names, and nothing in the knowledge base presented the old package names as current.
semantic_text: Kibi packages are published under the @getkibi npm scope. Every package published earlier under an unscoped kibi-* name gets a deprecated forwarding release, inside the version range of its last unscoped release, that depends on the matching @getkibi package and re-exports its modules, types and commands. Host launchers and the prepare script find the CLI and MCP server under either name.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: afc8b9deaf80683e6ed4778e13da8b2cb6d6e5815ea239e3cbf0627a21386768
semantic_inventory:
  - claim_key: CLAIM-D88B1FDB7AFCE958
    claim_text: Kibi packages are published under the @getkibi npm scope
    role: descriptive
    status: missing
    span:
      start: 0
      end: 56
  - claim_key: CLAIM-99C706E68BE50B67
    claim_text: Every package published earlier under an unscoped kibi-* name gets a deprecated forwarding release, inside the version range of its last unscoped release, that depends on the matching @getkibi package and re-exports its modules, types and commands
    role: descriptive
    status: missing
    span:
      start: 58
      end: 305
  - claim_key: CLAIM-DC2A8DB41248752B
    claim_text: Host launchers and the prepare script find the CLI and MCP server under either name
    role: descriptive
    status: missing
    span:
      start: 307
      end: 390
logic_claims:
  - CLAIM-D88B1FDB7AFCE958
  - CLAIM-99C706E68BE50B67
  - CLAIM-DC2A8DB41248752B
id: REQ-kibi-packages-published-under-getkibi-npm
type: req
---
Kibi packages are published under the @getkibi npm scope. Every package published earlier under an unscoped kibi-* name gets a deprecated forwarding release, inside the version range of its last unscoped release, that depends on the matching @getkibi package and re-exports its modules, types and commands. Host launchers and the prepare script find the CLI and MCP server under either name.

## Context

Projects installed before the move keep working through npm update while they move to the @getkibi names, and nothing in the knowledge base presented the old package names as current.

## Source

> Maintainer decision, 2026-12-08: "Approve as written" (on recording the @getkibi scope move as a requirement, worded as stated)
