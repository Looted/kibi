---
title: kibi check --changed --base <ref> and kb_check with changed:true and base must judge the commits merge-base(ref, HEAD)..HEAD as one commit onto the merge-base exactly as kibi check --staged would judge the same diff, in a scratch repository that never writes the real index, HEAD or working tree, and must refuse with exit code 1 and the gate's own codes whenever that gate would refuse
status: open
firmness: default
origin:
  kind: agent
  recorded_at: '2026-12-17T15:49:12.546Z'
  ref: Maintainer decision, 2026-12-17, approving this statement as worded.
  approved_by: maintainer
rationale: 'The commit gate ran only in a pre-commit hook that a fresh clone lacks and --no-verify skips: pull request 1026 added functions no requirement owned and the released gate refuses that diff when replayed. Judging a pull request''s range with the same gate in CI enforces it where it cannot be skipped; the gate stays the primary check and CI its backstop, so the verdict must be the staged gate''s own.'
semantic_text: kibi check --changed --base <ref> and kb_check with changed:true and base must judge the commits merge-base(ref, HEAD)..HEAD as one commit onto the merge-base exactly as kibi check --staged would judge the same diff, in a scratch repository that never writes the real index, HEAD or working tree, and must refuse with exit code 1 and the gate's own codes whenever that gate would refuse.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: d32028b5107b99d0397a88b372f16cb53fdff501aada1bdb43b147d57b392ef3
semantic_inventory:
  - claim_key: CLAIM-11C9113AB80BEAD9
    claim_text: kibi check --changed --base <ref> and kb_check with changed:true and base must judge the commits merge-base(ref, HEAD)..HEAD as one commit onto the merge-base exactly as kibi check --staged would judge the same diff, in a scratch repository that never writes the real index, HEAD or working tree, and must refuse with exit code 1 and the gate's own codes whenever that gate would refuse
    role: normative
    status: modeled
    span:
      start: 0
      end: 386
logic_claims:
  - CLAIM-11C9113AB80BEAD9
id: REQ-kibi-check-changed-base-ref-kb
type: req
semantic_clauses:
  - kibi check --changed --base <ref> and kb_check with changed:true and base must judge the commits merge-base(ref, HEAD)..HEAD as one commit onto the merge-base exactly as kibi check --staged would judge the same diff, in a scratch repository that never writes the real index, HEAD or working tree, and must refuse with exit code 1 and the gate's own codes whenever that gate would refuse.
required_evidence: tested
---
kibi check --changed --base <ref> and kb_check with changed:true and base must judge the commits merge-base(ref, HEAD)..HEAD as one commit onto the merge-base exactly as kibi check --staged would judge the same diff, in a scratch repository that never writes the real index, HEAD or working tree, and must refuse with exit code 1 and the gate's own codes whenever that gate would refuse.

## Context

The commit gate ran only in a pre-commit hook that a fresh clone lacks and --no-verify skips: pull request 1026 added functions no requirement owned and the released gate refuses that diff when replayed. Judging a pull request's range with the same gate in CI enforces it where it cannot be skipped. The gate stays the primary check and CI its backstop, so base mode judges exactly what kibi check --staged judges for the same diff as one commit; debt a commit does not add or change stays non-blocking there, which is how existing debt is kept from growing without blocking unrelated pull requests. Reason given by the maintainer when the work was assigned: the gate must run where it cannot be skipped.
