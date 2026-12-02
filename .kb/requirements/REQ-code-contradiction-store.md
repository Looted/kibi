---
title: Recorded code contradictions are stored per requirement and symbol and read from the working tree or a Git tree
status: open
priority: should
required_evidence: tested
tags:
  - firmness
  - check
semantic_text: Kibi must store each recorded code contradiction as a versioned JSON file at .kb/code-contradictions/<requirement id>/<symbol>--<digest>.json that carries the statement hash and the symbol's code hash. Kibi must read recorded code contradictions from the working tree and from a Git tree.
rationale: The contradicted verdict needs a store apart from firm-edit receipts, so a later receipt never overwrites the observation, and the commit gate must read it from the Git index as kb_check reads it from the working tree.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: e50829abb829b27d1250d2893601563bb2b3722bfe1c54783f7d113d4f69c2ed
semantic_inventory:
  - claim_key: CLAIM-7A5EC81E50FA50D5
    claim_text: Kibi must store each recorded code contradiction as a versioned JSON file at .kb/code-contradictions/<requirement id>/<symbol>--<digest>.json that carries the statement hash and the symbol's code hash
    role: normative
    status: modeled
    span:
      start: 0
      end: 200
    subjects:
      - kibi.firm_edit_review
  - claim_key: CLAIM-5F6E95D3DDFFEFF6
    claim_text: Kibi must read recorded code contradictions from the working tree and from a Git tree
    role: normative
    status: modeled
    span:
      start: 202
      end: 287
    subjects:
      - kibi.firm_edit_review
logic_claims:
  - CLAIM-7A5EC81E50FA50D5
  - CLAIM-5F6E95D3DDFFEFF6
origin:
  kind: agent
  approved_by: maintainer
  ref: 'Maintainer-approved statement (2026-12-02, decision card "Approve a second, non-firm requirement for where contradiction records are stored?", option "Approve as worded", 20:47Z): "Kibi must store each recorded code contradiction as a versioned JSON file at .kb/code-contradictions/<requirement id>/<symbol>--<digest>.json that carries the statement hash and the symbol''s code hash. Kibi must read recorded code contradictions from the working tree and from a Git tree."'
  recorded_at: '2026-12-02T20:49:41.229Z'
id: REQ-code-contradiction-store
type: req
---
Kibi must store each recorded code contradiction as a versioned JSON file at .kb/code-contradictions/<requirement id>/<symbol>--<digest>.json that carries the statement hash and the symbol's code hash. Kibi must read recorded code contradictions from the working tree and from a Git tree.

## Context

Storage behind REQ-firm-requirement-contradicted. One file per requirement and symbol keeps contradictions apart from .kb/firm-edit-reviews/; the file records the agent's note, the statement and code hashes, the symbol's lines, when it was recorded, and, once a holds verdict comes back, the person's words. The commit gate reads the files from the tree it checks; kb_check, kb_search and the hooks read them from the working tree.

## Source

> Maintainer-approved statement (2026-12-02, decision card "Approve a second, non-firm requirement for where contradiction records are stored?", option "Approve as worded", 20:47Z)
