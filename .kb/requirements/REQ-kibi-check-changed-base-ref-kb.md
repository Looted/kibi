---
title: kibi check --changed --base <ref> and kb_check with changed:true and base must judge the commits…
status: open
firmness: default
origin:
  kind: agent
  recorded_at: '2026-12-17T15:49:12.546Z'
rationale: 'The commit gate ran only in a pre-commit hook that a fresh clone lacks and --no-verify skips: pull request 1026 added five functions no requirement owned and the released gate refuses that diff when replayed. Running the same rules over a pull request''s range in CI enforces them where they cannot be skipped; letting edits to symbols that were already unowned pass keeps the existing debt from blocking unrelated pull requests, while the count of unowned symbols cannot grow.'
semantic_text: kibi check --changed --base <ref> and kb_check with changed:true and base must judge the commits merge-base(ref, HEAD)..HEAD as one commit onto the merge-base by the commit gate's rules, in a scratch repository that never writes the real index, HEAD or working tree; a symbol that already had no owner at the merge-base must be reported as inherited and not refuse, while a new unowned symbol, an unreviewed firm edit and every other refusal of the commit gate must refuse with exit code 1 and their codes.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 210faa0aa26724a644d0090ae1fcd616b6c86e5a596311bd83381d881a62898e
semantic_inventory:
  - claim_key: CLAIM-0F9424E8091A1CCB
    claim_text: kibi check --changed --base <ref> and kb_check with changed:true and base must judge the commits merge-base(ref, HEAD)..HEAD as one commit onto the merge-base by the commit gate's rules, in a scratch repository that never writes the real index, HEAD or working tree; a symbol that already had no owner at the merge-base must be reported as inherited and not refuse, while a new unowned symbol, an unreviewed firm edit and every other refusal of the commit gate must refuse with exit code 1 and their codes
    role: normative
    status: modeled
    span:
      start: 0
      end: 505
logic_claims:
  - CLAIM-0F9424E8091A1CCB
id: REQ-kibi-check-changed-base-ref-kb
type: req
semantic_clauses:
  - kibi check --changed --base <ref> and kb_check with changed:true and base must judge the commits merge-base(ref, HEAD)..HEAD as one commit onto the merge-base by the commit gate's rules, in a scratch repository that never writes the real index, HEAD or working tree; a symbol that already had no owner at the merge-base must be reported as inherited and not refuse, while a new unowned symbol, an unreviewed firm edit and every other refusal of the commit gate must refuse with exit code 1 and their codes.
---
kibi check --changed --base <ref> and kb_check with changed:true and base must judge the commits merge-base(ref, HEAD)..HEAD as one commit onto the merge-base by the commit gate's rules, in a scratch repository that never writes the real index, HEAD or working tree; a symbol that already had no owner at the merge-base must be reported as inherited and not refuse, while a new unowned symbol, an unreviewed firm edit and every other refusal of the commit gate must refuse with exit code 1 and their codes.

## Context

The commit gate ran only in a pre-commit hook that a fresh clone lacks and --no-verify skips: pull request 1026 added five functions no requirement owned and the released gate refuses that diff when replayed. Running the same rules over a pull request's range in CI enforces them where they cannot be skipped; letting edits to symbols that were already unowned pass keeps the existing debt from blocking unrelated pull requests, while the count of unowned symbols cannot grow.
