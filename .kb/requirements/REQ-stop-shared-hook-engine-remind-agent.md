---
title: At stop, the shared hook engine must remind the agent once about each source file edited through an edit tool or an in-place shell command that no later successful impact check covered
status: open
firmness: default
origin:
  kind: agent
  ref: 'Maintainer decision, 2026-12-23, on the listed rule wordings: "Approve all as listed".'
  approved_by: maintainer
  recorded_at: '2026-12-23T07:59:35.342Z'
rationale: An agent that edited source files without checking them should hear of it before it finishes, and a repeated reminder would loop a session that cannot run the check.
semantic_text: At stop, the shared hook engine must remind the agent once about each source file edited through an edit tool or an in-place shell command that no later successful impact check covered.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: c9dc2e882aaf645d0e9ff3603160e256ec3d4177e351ce2a860df57d443d5dfa
semantic_inventory:
  - claim_key: CLAIM-C4BF0364E435CD11
    claim_text: At stop, the shared hook engine must remind the agent once about each source file edited through an edit tool or an in-place shell command that no later successful impact check covered
    role: normative
    status: modeled
    span:
      start: 0
      end: 184
    subjects:
      - kibi.agent_core.stop_reminder
logic_claims:
  - CLAIM-C4BF0364E435CD11
id: REQ-stop-shared-hook-engine-remind-agent
type: req
approved_by: maintainer
required_evidence: tested
---
At stop, the shared hook engine must remind the agent once about each source file edited through an edit tool or an in-place shell command that no later successful impact check covered.

## Context

An agent that edited source files without checking them should hear of it before it finishes, and a repeated reminder would loop a session that cannot run the check.
