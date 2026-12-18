---
title: A shell edit the same command undoes is not counted as an edit
status: open
firmness: firm
origin:
  kind: agent
  approved_by: maintainer
  ref: 'Maintainer-approved statement (2026-12-18, "Approve as written"): "A shell command that changes a file and then puts it back in the same command, by copying or moving back a backup it made of that file or with git checkout -- or git restore, in a step that runs whatever the steps between them return, must not count as an edit of that file in any host hook."'
  recorded_at: '2026-12-18T16:15:18.876Z'
rationale: Agents measure or probe code with a temporary change that the same command undoes (a timing line added and the file restored from a copy). The firm-edit guard asked the person to confirm each such command although the file ends unchanged, which stopped unattended work many times a day.
semantic_text: A shell command that changes a file and then puts it back in the same command, by copying or moving back a backup it made of that file or with git checkout -- or git restore, in a step that runs whatever the steps between them return, must not count as an edit of that file in any host hook.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 43fad291a04246ef41c2081caaa662d67531105f9ce0dd3030d0097fb17348f9
semantic_inventory:
  - claim_key: CLAIM-EFCF41E7357C338B
    claim_text: A shell command that changes a file and then puts it back in the same command, by copying or moving back a backup it made of that file or with git checkout -- or git restore, in a step that runs whatever the steps between them return, must not count as an edit of that file in any host hook
    role: normative
    status: modeled
    span:
      start: 0
      end: 290
logic_claims:
  - CLAIM-EFCF41E7357C338B
id: REQ-shell-command-changes-file-then-puts
type: req
required_evidence: tested
---
A shell command that changes a file and then puts it back in the same command, by copying or moving back a backup it made of that file or with git checkout -- or git restore, in a step that runs whatever the steps between them return, must not count as an edit of that file in any host hook.

## Context

Agents measure or probe code with a temporary change that the same command undoes (a timing line added and the file restored from a copy). The firm-edit guard asked the person to confirm each such command although the file ends unchanged, which stopped unattended work many times a day.
