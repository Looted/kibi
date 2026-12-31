---
title: Qualified language analysis preserves deterministic scope and stable identities
status: open
text_ref: docs/architecture/multilingual-language-catalog.md
semantic_text: A .h header with no sign of C++ or Objective-C in its code shall be read as C. Source classification must resolve a .pl file to Perl or Prolog only from a consistent explicit language signal, its shebang, or bounded leading content that is unambiguous between the two languages. Source classification must derive extensionless Python, Bash, Ruby and JavaScript language hints from bounded shebang text without executing source. Qualified Java, C# and C++ callable locators must remain stable when another supported overload is added. HCL declaration records must preserve structural scope without implying executable-symbol proof. Prolog analysis must return one symbol per predicate name and arity that spans the PlDoc block above its first clause through its last clause. Prolog analysis must return each plunit test unit and each test in it as a distinct symbol.
semantic_clauses:
  - A .h header with no sign of C++ or Objective-C in its code shall be read as C
  - Source classification must resolve a .pl file to Perl or Prolog only from a consistent explicit language signal, its shebang, or bounded leading content that is unambiguous between the two languages
  - Source classification must derive extensionless Python, Bash, Ruby and JavaScript language hints from bounded shebang text without executing source
  - Qualified Java, C# and C++ callable locators must remain stable when another supported overload is added
  - HCL declaration records must preserve structural scope without implying executable-symbol proof
  - Prolog analysis must return one symbol per predicate name and arity that spans the PlDoc block above its first clause through its last clause
  - Prolog analysis must return each plunit test unit and each test in it as a distinct symbol
logic_claims:
  - CLAIM-A1834BEF221C3AEA
  - CLAIM-74CCA0B4217E88FE
  - CLAIM-C8E3056966B4FF2A
  - CLAIM-1B48A4FB9D21C6C4
  - CLAIM-68ABFA8E7140BC5A
  - CLAIM-CA1F42A97DACEBAD
  - CLAIM-9F27A5506C6CFF7E
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: a108d0702a43151bb1e013827fe1af1faecf23aacc4a9a5b23e38258da085dde
semantic_inventory:
  - claim_key: CLAIM-A1834BEF221C3AEA
    claim_text: A .h header with no sign of C++ or Objective-C in its code shall be read as C
    role: normative
    status: modeled
    span:
      start: 0
      end: 77
  - claim_key: CLAIM-74CCA0B4217E88FE
    claim_text: Source classification must resolve a .pl file to Perl or Prolog only from a consistent explicit language signal, its shebang, or bounded leading content that is unambiguous between the two languages
    role: normative
    status: modeled
    span:
      start: 79
      end: 277
  - claim_key: CLAIM-C8E3056966B4FF2A
    claim_text: Source classification must derive extensionless Python, Bash, Ruby and JavaScript language hints from bounded shebang text without executing source
    role: normative
    status: modeled
    span:
      start: 279
      end: 426
  - claim_key: CLAIM-1B48A4FB9D21C6C4
    claim_text: Qualified Java, C# and C++ callable locators must remain stable when another supported overload is added
    role: normative
    status: modeled
    span:
      start: 428
      end: 532
  - claim_key: CLAIM-68ABFA8E7140BC5A
    claim_text: HCL declaration records must preserve structural scope without implying executable-symbol proof
    role: normative
    status: modeled
    span:
      start: 534
      end: 629
  - claim_key: CLAIM-CA1F42A97DACEBAD
    claim_text: Prolog analysis must return one symbol per predicate name and arity that spans the PlDoc block above its first clause through its last clause
    role: normative
    status: modeled
    span:
      start: 631
      end: 772
  - claim_key: CLAIM-9F27A5506C6CFF7E
    claim_text: Prolog analysis must return each plunit test unit and each test in it as a distinct symbol
    role: normative
    status: modeled
    span:
      start: 774
      end: 864
tags:
  - multilingual
  - language-catalog
  - source-classification
id: REQ-multilingual-language-catalog
type: req
origin:
  kind: agent
  ref: 'Maintainer request, 2026-10-30, to add SWI-Prolog source analysis, including telling Perl and Prolog .pl files apart by content: "Can we now handle https://github.com/Looted/kibi/issues/614?"; maintainer approval, 2026-12-30: "Yes, change the rule to say so" to the question "Read a .h header with no C++ or Objective-C in it as C?", with the wording "A .h header with no sign of C++ or Objective-C in its code shall be read as C."'
  approved_by: maintainer
  recorded_at: '2026-10-30T14:48:20.893Z'
firmness: firm
rationale: "Guessing a file's language from ambiguous signals assigns symbols to the wrong reader and changes their identities between runs, so classification decides only on consistent evidence. When a .h header shows no other language, C is the exact reading: a C header also parses as C++, but the reverse does not hold."
---
A .h header with no sign of C++ or Objective-C in its code shall be read as C. Source classification must resolve a .pl file to Perl or Prolog only from a consistent explicit language signal, its shebang, or bounded leading content that is unambiguous between the two languages. Source classification must derive extensionless Python, Bash, Ruby and JavaScript language hints from bounded shebang text without executing source. Qualified Java, C# and C++ callable locators must remain stable when another supported overload is added. HCL declaration records must preserve structural scope without implying executable-symbol proof. Prolog analysis must return one symbol per predicate name and arity that spans the PlDoc block above its first clause through its last clause. Prolog analysis must return each plunit test unit and each test in it as a distinct symbol.

## Context
This is about a header classified from the file alone. A language the caller names decides instead, and a `#!` line is a language signal of its own that no `.h` language matches, so it is reported as a conflict.

## Rationale
Guessing a file's language from ambiguous signals assigns symbols to the wrong reader and changes their identities between runs, so classification decides only on consistent evidence. When a .h header shows no other language, C is the exact reading: a C header also parses as C++, but the reverse does not hold.

## Source

> Maintainer request, 2026-10-30, to add SWI-Prolog source analysis, including telling Perl and Prolog .pl files apart by content: "Can we now handle https://github.com/Looted/kibi/issues/614?"; maintainer approval, 2026-12-30: "Yes, change the rule to say so" to the question "Read a .h header with no C++ or Objective-C in it as C?", with the wording "A .h header with no sign of C++ or Objective-C in its code shall be read as C."