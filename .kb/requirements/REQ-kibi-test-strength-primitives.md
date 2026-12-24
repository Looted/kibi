---
title: Exported test-strength functions do not credit unasserted tests or uncalled code
status: open
priority: should
origin:
  kind: agent
  ref: 'Maintainer decision, 2026-12-23, on the listed rule wordings: "Approve all as listed".'
  approved_by: maintainer
  recorded_at: '2026-12-23T09:33:22.451Z'
rationale: 'A passing run does not show that a test asserted anything, or that the code a symbol names was called: a runtime executes the declaration line of an arrow function when its module is imported.'
semantic_text: Kibi's test oracle analyzer must report a test that has no assertion. Kibi trace verification must not count a symbol as executed when only its declaration line ran. Kibi micro-mutation planning must not plan a mutation inside a string or a comment.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: f7df848701ca5a0b31de80987571b890e825b762effa25ef93b3f5d9db4178f4
semantic_inventory:
  - claim_key: CLAIM-BF1483BC99E0492F
    claim_text: Kibi's test oracle analyzer must report a test that has no assertion
    role: normative
    status: modeled
    span:
      start: 0
      end: 68
    subjects:
      - kibi.test_strength_analysis
  - claim_key: CLAIM-6D7DBFFFE24B6DA1
    claim_text: Kibi trace verification must not count a symbol as executed when only its declaration line ran
    role: normative
    status: modeled
    span:
      start: 70
      end: 164
    subjects:
      - kibi.test_strength_analysis
  - claim_key: CLAIM-AAEBE675C8B6B411
    claim_text: Kibi micro-mutation planning must not plan a mutation inside a string or a comment
    role: normative
    status: modeled
    span:
      start: 166
      end: 248
    subjects:
      - kibi.test_strength_analysis
logic_claims:
  - CLAIM-BF1483BC99E0492F
  - CLAIM-6D7DBFFFE24B6DA1
  - CLAIM-AAEBE675C8B6B411
id: REQ-kibi-test-strength-primitives
type: req
approved_by: maintainer
required_evidence: tested
---
Kibi's test oracle analyzer must report a test that has no assertion. Kibi trace verification must not count a symbol as executed when only its declaration line ran. Kibi micro-mutation planning must not plan a mutation inside a string or a comment.

## Context

A passing run does not show that a test asserted anything, or that the code a symbol names was called: a runtime executes the declaration line of an arrow function when its module is imported.
