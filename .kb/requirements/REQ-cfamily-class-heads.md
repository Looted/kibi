---
title: Reading past the annotation macros of a C or C++ class head loses no declaration
status: open
firmness: default
required_evidence: tested
semantic_text: Kibi must not lose a declaration by reading a C or C++ class head without its annotation macros, other than one named after a macro it left out.
rationale: The grammar reads an annotation macro before a class name, as in `class API_EXPORT Widget`, as the name of the class, so Kibi listed the macro and not the class.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: b7d829ca2c3e213d131c74349fb5d21b530ccf2de9f1f544f22a675ad994d7be
semantic_inventory:
  - claim_key: CLAIM-281D7A8A2364F133
    claim_text: Kibi must not lose a declaration by reading a C or C++ class head without its annotation macros, other than one named after a macro it left out
    role: normative
    status: modeled
    span:
      start: 0
      end: 143
    subjects:
      - kibi.plugin.cfamily_symbols
    reason: Grounded by the linked fact with this claim key.
logic_claims:
  - CLAIM-281D7A8A2364F133
origin:
  kind: agent
  ref: 'Maintainer decision, 2026-12-29, choosing "Approve this rule" for the statement: "Kibi must not lose a declaration by reading a C or C++ class head without its annotation macros, other than one named after a macro it left out."'
  approved_by: maintainer
  recorded_at: '2026-12-29T08:54:49.000Z'
id: REQ-cfamily-class-heads
type: req
---
Kibi must not lose a declaration by reading a C or C++ class head without its annotation macros, other than one named after a macro it left out.

## Why

The grammar reads an annotation macro before a class name, as in `class API_EXPORT Widget`, as the name of the class, so Kibi listed the macro and not the class.

## Context

Kibi reads the macro words between `class`, `struct` or `union` and the name as blank, and checks each file so changed against the file as written. A declaration is lost when it is no longer listed under its name, or has moved out of a class or namespace, or into a class it does not stand in, or has another signature; then the file is read as written. So is a file that reads without error only as written. Where errors remain past the heads, the file is also read as written when the body of a head read past closes in another `#if` branch than it opens in or not at all, and when a declaration outside every such body would gain a class.

A macro after the name, as in `class Foo FINAL {`, is read past in the same way where the source settles that a class body follows: a base clause, an access label, a member function or a statement between the braces, and after a macro with arguments only a base clause or an access label. Where `{` follows and nothing settles it, as in `struct Foo BAR {}`, the braces could initialize a variable: the head stays as written and its line is reported.

A word is taken for a macro by its spelling: upper case, reserved, or a prefix before upper case. A head stays as written, so that the class is listed under the macro's name or not at all, for a forward declaration other than `class X_API Name;` with an export macro, a name that does not start in lower case and no class or function around it, for a head with a directive line between `class` and the name, for a body over 4,000 characters before anything tells that it is one, for `struct PACKED Name {};` (it could as well declare a variable), for a name written with letters outside ASCII, for macro arguments nested more than four deep, and for a body that cannot be told from the braces of a variable.

`.m` files go through the same reading; the statement keeps naming the languages its approval names.