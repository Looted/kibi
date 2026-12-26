---
title: What Kibi reads as declarations in C, C++ and C#
status: open
firmness: firm
required_evidence: tested
semantic_text: In C, C++ and C# files, Kibi must report the types, functions and methods that the file declares.
rationale: A declaration that is left out of an analysis reported as complete cannot carry a requirement link, and an edit to it goes unjudged.
origin:
  kind: agent
  ref: 'Maintainer approval, 2026-12-26: "Approve the rule". The approved rule is "In C, C++, C# and Objective-C files, Kibi must report the types, functions and methods declared in every #if branch. A macro it cannot read must be reported as partly analyzed and must block a commit only when the commit changes that place." This requirement records its report of the types, functions and methods that C, C++ and C# files declare.'
  approved_by: maintainer
  recorded_at: '2026-12-26T18:33:28.499Z'
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 2a5021706f42649cfcd27f501a157391375e093a23a1b1a6d02883bd07655692
semantic_inventory:
  - claim_key: CLAIM-AF54C6BF5E4E9DC8
    claim_text: In C, C++ and C# files, Kibi must report the types, functions and methods that the file declares
    role: normative
    status: modeled
    span:
      start: 0
      end: 96
logic_claims:
  - CLAIM-AF54C6BF5E4E9DC8
id: REQ-c-family-declarations
type: req
---
In C, C++ and C# files, Kibi must report the types, functions and methods that the file declares.

## Why

A declaration that is left out of an analysis reported as complete cannot carry a requirement link, and an edit to it goes unjudged.

## Context

Not covered yet:

- Objective-C files.
- Vouching for every `#if` branch. A C or C++ file with conditional compilation is reported as partly analyzed, except for an include guard and a C++ `extern "C"` guard, which are read through, and an `#if 0` block with no `#else` or `#elif`, which is skipped. A C# file has every branch read, and is reported as partly analyzed when the branches do not parse together or two declarations get the same locator.
- Declarations that only a macro's expansion makes.
- Limiting a block to the place of a macro Kibi cannot read. Such a macro can still make Kibi report the whole file as partly analyzed.
- Some declarations inside a function body: unions, aliases, typedefs of a pointer, array or function type, and C# local functions.

## Why this changed

The earlier draft listed kinds of declaration and also promised C# events, indexers and unchanged locators, none of which was approved. The approved rule states what must be reported, so this requirement records that rule in place of the draft.

## Source

> Maintainer approval, 2026-12-26: "Approve the rule". The approved rule is "In C, C++, C# and Objective-C files, Kibi must report the types, functions and methods declared in every #if branch. A macro it cannot read must be reported as partly analyzed and must block a commit only when the commit changes that place." This requirement records its report of the types, functions and methods that C, C++ and C# files declare.
