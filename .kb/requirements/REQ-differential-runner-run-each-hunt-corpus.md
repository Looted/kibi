---
title: The differential runner must run each hunt-corpus scenario in an isolated environment with no locale, kill any program that outlives its timeout, and compare only output normalised for paths, versions, times and process ids
status: open
firmness: default
origin:
  kind: agent
  ref: Maintainer decision, 2026-12-18, approving this statement as worded.
  approved_by: maintainer
  recorded_at: '2026-12-18T16:08:23.582Z'
rationale: A comparison against the last release is only worth reading if every difference is a behaviour change, so state the runner cannot control, such as the host's locale, home directory, Git configuration or run-specific paths, must not reach the output.
semantic_text: The differential runner must run each hunt-corpus scenario in an isolated environment with no locale, kill any program that outlives its timeout, and compare only output normalised for paths, versions, times and process ids.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 68511592ce0442da38a9e47ab5db8b2d6c23bba9d3b9375dfa69726c359d3686
semantic_inventory:
  - claim_key: CLAIM-9B1C6DC2BF6201F9
    claim_text: The differential runner must run each hunt-corpus scenario in an isolated environment with no locale, kill any program that outlives its timeout, and compare only output normalised for paths, versions, times and process ids
    role: normative
    status: modeled
    span:
      start: 0
      end: 223
    subjects:
      - kibi.ci.differential_gate
logic_claims:
  - CLAIM-9B1C6DC2BF6201F9
id: REQ-differential-runner-run-each-hunt-corpus
type: req
required_evidence: tested
---
The differential runner must run each hunt-corpus scenario in an isolated environment with no locale, kill any program that outlives its timeout, and compare only output normalised for paths, versions, times and process ids.

## Context

A comparison against the last release is only worth reading if every difference is a behaviour change, so state the runner cannot control, such as the host's locale, home directory, Git configuration or run-specific paths, must not reach the output.
