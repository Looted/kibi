---
title: How Kibi names what an Objective-C file declares
status: open
semantic_text: In an Objective-C file, Kibi must report a class once for its @interface, class extension and @implementation, a category as Class(Category), a protocol as protocol.Name, a method by its whole selector (with + or - where its class has both), and a property and its getter as one symbol.
rationale: A requirement links to a declaration by its name, so what is one declaration must be one symbol, under a name that stays when lines move.
origin:
  kind: agent
  ref: 'Maintainer decision, 2026-12-29, choosing "Approve this rule" for the statement: "In an Objective-C file, Kibi must report a class once for its @interface, class extension and @implementation, a category as Class(Category), a protocol as protocol.Name, a method by its whole selector (with + or - where its class has both), and a property and its getter as one symbol."'
  approved_by: maintainer
  recorded_at: '2026-12-29T19:36:38.000Z'
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 0e573b0bf569f36029c0d1397c08205327026cb845fb1b32f5b0412f46e37536
semantic_inventory:
  - claim_key: CLAIM-0993DD24BE5E4120
    claim_text: In an Objective-C file, Kibi must report a class once for its @interface, class extension and @implementation, a category as Class(Category), a protocol as protocol.Name, a method by its whole selector (with + or - where its class has both), and a property and its getter as one symbol
    role: normative
    status: modeled
    span:
      start: 0
      end: 285
logic_claims:
  - CLAIM-0993DD24BE5E4120
id: REQ-objc-declaration-names
type: req
required_evidence: tested
---
In an Objective-C file, Kibi must report a class once for its @interface, class extension and @implementation, a category as Class(Category), a protocol as protocol.Name, a method by its whole selector (with + or - where its class has both), and a property and its getter as one symbol.

## Why

A requirement links to a declaration by its name, so what is one declaration must be one symbol, under a name that stays when lines move.

## Context

A property declared again, as a class extension does to make it writable, keeps the getter it was first given. A property that is named as another property's getter stays a symbol of its own.

A selector part after the first, in capitals with an underscore, as in `- (void)set:(int)x FOR_KEY:(int)k;`, is taken for a macro. The method is then listed as `set::`, and its line is reported as partly analyzed.