---
title: A directory name below src does not make production code a test
status: open
firmness: default
origin:
  kind: agent
  ref: 'Maintainer decision, 2026-12-23, on the listed rule wordings: "Approve all as listed".'
  approved_by: maintainer
  recorded_at: '2026-12-23T08:02:50.286Z'
rationale: Production modules live in directories with those names, such as operations/specs, and classifying them as tests stopped their linked requirements from reaching the agent on edit.
semantic_text: A Kibi hook must treat a code file below a src directory as production source when only a directory name such as specs, test or fixtures suggests test code.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: c37bec8fb0a13bac53a9950d10aecd75e02d450c533b3c36fceda9ada7c6d08b
semantic_inventory:
  - claim_key: CLAIM-1EA5157A83F68740
    claim_text: A Kibi hook must treat a code file below a src directory as production source when only a directory name such as specs, test or fixtures suggests test code
    role: normative
    status: modeled
    span:
      start: 0
      end: 155
    subjects:
      - kibi.host.path_class
logic_claims:
  - CLAIM-1EA5157A83F68740
id: REQ-kibi-hook-treat-code-file-below
type: req
approved_by: maintainer
required_evidence: tested
---
A Kibi hook must treat a code file below a src directory as production source when only a directory name such as specs, test or fixtures suggests test code.

## Context

Production modules live in directories with those names, such as operations/specs, and classifying them as tests stopped their linked requirements from reaching the agent on edit.
