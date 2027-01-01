---
title: A pending changeset's claim of equivalence, refusal, universality or removal must link a test that asserts it through a public route, and the pre-commit hook, bun run release:check and CI must fail on a claim that does not
status: open
firmness: default
required_evidence: tested
origin:
  kind: agent
  ref: Maintainer decision, 2026-12-18, approving this statement as worded.
  approved_by: maintainer
  recorded_at: '2026-12-18T16:39:02.122Z'
semantic_text: A pending changeset's claim of equivalence, refusal, universality or removal must link a test that asserts it through a public route, and the pre-commit hook, bun run release:check and CI must fail on a claim that does not.
rationale: Several changesets of one release promised behaviour the code did not have (the same output as before, a refusal with a named code, support on every host, an input no longer needed); a sentence tied to a CLI, MCP or hook test that asserts it makes the release notes a checked claim.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 45ed026a50374777352178f5342fb34cc3ee1c99ba258e248d0bc40349b40a0a
semantic_inventory:
  - claim_key: CLAIM-A76036969C698F60
    claim_text: A pending changeset's claim of equivalence, refusal, universality or removal must link a test that asserts it through a public route, and the pre-commit hook, bun run release:check and CI must fail on a claim that does not
    role: normative
    status: modeled
    span:
      start: 0
      end: 222
    subjects:
      - kibi.release.notes
logic_claims:
  - CLAIM-A76036969C698F60
id: REQ-changeset-claims-link-tests
type: req
---
A pending changeset's claim of equivalence, refusal, universality or removal must link a test that asserts it through a public route, and the pre-commit hook, bun run release:check and CI must fail on a claim that does not.

## Context

Several changesets of one release promised behaviour the code did not have (the same output as before, a refusal with a named code, support on every host, an input no longer needed); a sentence tied to a CLI, MCP or hook test that asserts it makes the release notes a checked claim.
