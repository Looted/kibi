---
title: Leaving out a part of a C or C++ file for a macro moves no declaration outside it
status: open
firmness: default
required_evidence: tested
semantic_text: Kibi must not leave out a part of a C or C++ file because of a macro when a declaration that it had read without an error outside the part would then be missing or have another locator.
rationale: Leaving a part out changes how the grammar reads the rest, so it can drop or move a declaration that was read correctly, while only the part is reported.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 9208aee09ae0c2c2d611d5a3903d5c4450dcea03e1f0857521d2dc1d55289f2c
semantic_inventory:
  - claim_key: CLAIM-A3A6902F126C3F33
    claim_text: Kibi must not leave out a part of a C or C++ file because of a macro when a declaration that it had read without an error outside the part would then be missing or have another locator
    role: normative
    status: modeled
    span:
      start: 0
      end: 184
    subjects:
      - kibi.plugin.cfamily_symbols
    reason: Grounded by the linked fact with this claim key.
logic_claims:
  - CLAIM-A3A6902F126C3F33
origin:
  kind: agent
  ref: 'Maintainer decision, 2026-12-29, choosing "Approve this rule" for the statement: "Kibi must not leave out a part of a C or C++ file because of a macro when a declaration that it had read without an error outside the part would then be missing or have another locator."'
  approved_by: maintainer
  recorded_at: '2026-12-29T08:54:50.000Z'
id: REQ-cfamily-left-out-keeps-names
type: req
---
Kibi must not leave out a part of a C or C++ file because of a macro when a declaration that it had read without an error outside the part would then be missing or have another locator.

## Why

Leaving a part out changes how the grammar reads the rest, so it can drop or move a declaration that was read correctly, while only the part is reported.

## Context

A declaration is outside the part when its name is not on one of the part's lines. One that the grammar had read under a syntax error may come to have another locator, as long as its name is still read where it stands. Where a part cannot be left out, the file is reported as partly analyzed as a whole.

Kibi also leaves a part in where the file alone shows that a macro in it may open or close something around other lines: a name such as `X_BEGIN` or `X_END` beside another like it, an unbalanced `#define`, a macro alone on its line with nothing after it in its block, or two that each start a line with declarations between them.

Both lines of a pair of macros that is read apart count as parts here. The pair is left as written when a declaration outside them and outside the other parts would be missing or have another locator with both macros blank. A namespace that the file's own `#define` gives a pair is added to the names between its macros: that reads the macro as defined and leaves nothing out.