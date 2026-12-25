---
title: kibi-claude understands the tool names and edit fields of compatible hosts
status: open
priority: must
required_evidence: tested
semantic_text: The kibi-claude hooks must treat the Execute tool as Bash, the Create tool as Write, the old_str and new_str fields of an Edit as old_string and new_string, and every file of an ApplyPatch envelope as an edited file.
rationale: Factory Droid installs Claude Code plugins but names its tools differently, so shell commands, new files and patches ran no hook and the firm-requirement warning missed edits.
origin:
  kind: agent
  ref: Maintainer go-ahead of 2026-12-25 to test and support Factory Droid and Kilo Code.
  recorded_at: '2026-12-25T01:41:52.110Z'
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: abcfa751e22b2fcc964a335200c42de4dce54ec17bd5ea371c197fda964e6d91
semantic_inventory:
  - claim_key: CLAIM-5777394994A29BB4
    claim_text: The kibi-claude hooks must treat the Execute tool as Bash, the Create tool as Write, the old_str and new_str fields of an Edit as old_string and new_string, and every file of an ApplyPatch envelope as an edited file
    role: normative
    status: modeled
    span:
      start: 0
      end: 215
    subjects:
      - kibi.claude_compatible_host
logic_claims:
  - CLAIM-5777394994A29BB4
id: REQ-claude-compatible-host-tool-names
type: req
---
The kibi-claude hooks must treat the Execute tool as Bash, the Create tool as Write, the old_str and new_str fields of an Edit as old_string and new_string, and every file of an ApplyPatch envelope as an edited file.

## Context

Factory Droid installs Claude Code plugins but names its tools differently, so shell commands, new files and patches ran no hook and the firm-requirement warning missed edits.

## Source

> Maintainer go-ahead of 2026-12-25 to test and support Factory Droid and Kilo Code.
