---
title: kibi-claude understands the tool names and edit fields of compatible hosts
status: open
priority: must
required_evidence: tested
semantic_text: The kibi-claude hooks must treat the Execute tool as Bash, the Create tool as Write, the old_str and new_str fields of an Edit as old_string and new_string, and the files of an ApplyPatch envelope as edited files.
rationale: Factory Droid installs Claude Code plugins but names its tools differently, so shell commands, new files and patches ran no hook and the firm-requirement warning missed edits.
origin:
  kind: agent
  ref: Maintainer go-ahead of 2026-12-25 to test and support Factory Droid and Kilo Code. Maintainer decision, 2026-12-25, choosing "Approve all as worded" on the question "Approve the 15 new requirement statements for the new harness support?".
  approved_by: maintainer
  recorded_at: '2026-12-25T04:45:31.058Z'
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: f2a2d117a82387dd0f34a41209b69d4f0d621038126a975a2f8152cf44608332
semantic_inventory:
  - claim_key: CLAIM-36B2C83591FBF9C1
    claim_text: The kibi-claude hooks must treat the Execute tool as Bash, the Create tool as Write, the old_str and new_str fields of an Edit as old_string and new_string, and the files of an ApplyPatch envelope as edited files
    role: normative
    status: modeled
    span:
      start: 0
      end: 212
    subjects:
      - kibi.claude_compatible_host
logic_claims:
  - CLAIM-36B2C83591FBF9C1
id: REQ-claude-compatible-host-tool-names
type: req
approved_by: maintainer
---
The kibi-claude hooks must treat the Execute tool as Bash, the Create tool as Write, the old_str and new_str fields of an Edit as old_string and new_string, and the files of an ApplyPatch envelope as edited files.

## Context

Factory Droid installs Claude Code plugins but names its tools differently, so shell commands, new files and patches ran no hook and the firm-requirement warning missed edits.

## Source

> Maintainer go-ahead of 2026-12-25 to test and support Factory Droid and Kilo Code. Maintainer decision, 2026-12-25, choosing "Approve all as worded" on the question "Approve the 15 new requirement statements for the new harness support?".
