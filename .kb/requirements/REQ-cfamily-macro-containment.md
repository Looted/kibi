---
title: A macro Kibi cannot read blocks a commit at its place, not the whole C, C++ or Objective-C file
status: open
firmness: firm
required_evidence: tested
semantic_text: A part of a C, C++ or Objective-C file that Kibi leaves out because of a macro must be reported as partly analyzed and must block a commit only when the commit changes that place.
rationale: A macro Kibi cannot read used to make it report the whole file as partly analyzed, which blocked every change to the file, or listed the macro as a name.
origin:
  kind: agent
  ref: 'Maintainer approval, 2026-12-26: "Approve the rule". The approved rule is "In C, C++, C# and Objective-C files, Kibi must report the types, functions and methods declared in every #if branch. A macro it cannot read must be reported as partly analyzed and must block a commit only when the commit changes that place." This requirement records its second sentence for the parts of a C, C++ or Objective-C file that Kibi can set apart.'
  approved_by: maintainer
  recorded_at: '2026-12-26T18:21:00.000Z'
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: cd99d15e45d6bdf7f1ad84c5905d62b5d13aa2712e08b64d3617eac7adfe04d2
semantic_inventory:
  - claim_key: CLAIM-DC5CE77DD21B700B
    claim_text: A part of a C, C++ or Objective-C file that Kibi leaves out because of a macro must be reported as partly analyzed and must block a commit only when the commit changes that place
    role: normative
    status: modeled
    span:
      start: 0
      end: 178
logic_claims:
  - CLAIM-DC5CE77DD21B700B
id: REQ-cfamily-macro-containment
type: req
---
A part of a C or C++ file that Kibi leaves out because of a macro must be reported as partly analyzed and must block a commit only when the commit changes that place.

## Why

A macro Kibi cannot read used to make it report the whole file as partly analyzed, which blocked every change to the file, or listed the macro as a name.

## Context

The approved rule says a macro Kibi cannot read must be reported as partly analyzed and must block a commit only when the commit changes that place. This requirement states it for the parts Kibi can set apart; a file it cannot set apart is still refused as a whole, so the statement of REQ-c-family-declarations is not widened.

A pair of macros that opens and closes something around other lines is read before that: each alone on a line where a statement starts, named alike but for one word (begin and end, start and end or stop, open and close, push and pop, enter and leave), with balanced brackets between. Where the file's own `#define`s in force where each macro stands give the pair namespaces, linkage blocks or nothing, each macro is read as its definition says, which leaves no part out. A `#define` is in force when it stands before the macro, outside `#if 0`, with no `#undef` since, and no condition decides it: definitions in every branch of one conditional that agree are in force, and the include guard of the file is no condition. Where the file does not say, each of the two lines is a part left out, and a name between them is listed without what the macro adds, so it may lack a namespace or `extern "C"` linkage, which the finding says. A pair whose definitions hold braces Kibi does not recognise, or give blocks that do not balance, is left as written. Any other definition, such as `public:` or `static int a;`, does not say what the pair adds, so each of its two lines is a part left out.

In an Objective-C class, protocol or category each member is tried on its own, and no macro inside one is taken to open or close something around its methods.

A part is left out only when it holds a macro and balances its brackets, no macro in it outside another macro's arguments is named as one of a pair that is not read as above, the file then parses, and every declaration Kibi had read outside the part without an error, keeps its locator (REQ-cfamily-left-out-keeps-names). Nothing is left out of a file in which a macro that stands alone where a statement starts is named as one of a pair, has an unbalanced #define there or has nothing after it in its block, or in which two macros of such parts each start a line, with only their arguments after them and neither an entry of a list, with declarations between them. A pair that neither its names nor the file shows is read as written, and names between its two macros may lack what the pair adds, with no finding on their lines. Reading past a macro alone on the line before a function is another matter (REQ-cfamily-left-out-keeps-names): there the same macro standing twice with declarations between is read past, and two different ones are not. Those arguments may run over lines and have brackets nested at most two deep. A word is taken for a macro by its spelling: upper case, reserved, or a prefix before upper case.

A name listed from inside a part may lack what the macro adds. A name Kibi takes for a macro call is REQ-cfamily-macro-calls's. Some real syntax errors beside a macro are reported as an unread macro.

The commit changes a place when it adds, edits or removes one of its lines. Lines that only move, and a place edited into the text of another place that the commit deletes, are no change to this check, but for an impact review a moved part counts as changed. Deleting a whole part is not blocked by this check. An impact review is judged by the policy committed in the base branch, so a project without one has to commit it before a change to such a place can be reviewed.

## Source

> Maintainer approval, 2026-12-26: "Approve the rule". The approved rule is "In C, C++, C# and Objective-C files, Kibi must report the types, functions and methods declared in every #if branch. A macro it cannot read must be reported as partly analyzed and must block a commit only when the commit changes that place." This requirement records its second sentence for the parts of a C or C++ file that Kibi can set apart.