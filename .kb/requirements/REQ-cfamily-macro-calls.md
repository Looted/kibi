---
title: A name Kibi leaves out as a macro call makes the C or C++ file partly analyzed there
status: open
origin:
  kind: agent
  ref: 'Maintainer approval, 2026-12-26: "Approve the rule". The approved rule is "In C, C++, C# and Objective-C files, Kibi must report the types, functions and methods declared in every #if branch. A macro it cannot read must be reported as partly analyzed and must block a commit only when the commit changes that place." This requirement records its report of a macro Kibi cannot read for the names it leaves out as macro calls.'
  approved_by: maintainer
  recorded_at: '2026-12-27T20:41:03.912Z'
firmness: firm
required_evidence: tested
semantic_text: Where Kibi leaves out a name in a C or C++ file because it takes the name for a macro call, it must report the file as partly analyzed at that place.
rationale: A name that a macro makes is not written in the source, so listing the macro in its place names something that does not exist, and dropping it without a word would report the file as fully read.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 598068021559350dcbfd52cfa97e40bea7d7099aa9b590c9876903d00b5df192
semantic_inventory:
  - claim_key: CLAIM-2A15D1532B03F1B3
    claim_text: Where Kibi leaves out a name in a C or C++ file because it takes the name for a macro call, it must report the file as partly analyzed at that place
    role: normative
    status: modeled
    span:
      start: 0
      end: 148
    subjects:
      - kibi.plugin.cfamily_symbols
    reason: Grounded by the linked fact with this claim key.
logic_claims:
  - CLAIM-2A15D1532B03F1B3
id: REQ-cfamily-macro-calls
type: req
---
Where Kibi leaves out a name in a C or C++ file because it takes the name for a macro call, it must report the file as partly analyzed at that place.

## Why

A name that a macro makes is not written in the source, so listing the macro in its place names something that does not exist, and dropping it without a word would report the file as fully read.

## Context

Kibi takes a name for a macro call only where it is spelled as a macro (upper case, reserved, or a prefix before upper case) and has arguments after it like a function. Where a second argument list follows, as in `void UPB_PRIVATE(init)(int a);`, the declaration is listed as the source writes it, under `UPB_PRIVATE(init)`, which in C++ carries the signature, as in `UPB_PRIVATE(init)(int)`, so nothing is left out. The name is not listed where the declaration has no body, no type stands before the name and it is not a constructor of the class around it. Where there is a type and no body, and the arguments are one or more bare words in lower case that do not end in `_t`, the line could also declare the name, so the name is listed, and reported too, unless the declaration is `virtual`, has `=` or has something after its arguments.

Three forms are not reported. A definition with a body and no type before it, such as `TEST(Suite, Name) {}`, stays listed under the macro's name, as the source names it that way. `friend MAKE_X(y);` and `MAKE_X(y);` at file scope are read as no declaration.

## Source

> Maintainer approval, 2026-12-26: "Approve the rule". The approved rule is "In C, C++, C# and Objective-C files, Kibi must report the types, functions and methods declared in every #if branch. A macro it cannot read must be reported as partly analyzed and must block a commit only when the commit changes that place." This requirement records its report of a macro Kibi cannot read for the names it leaves out as macro calls.