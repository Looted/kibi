---
title: A local variable of a C-family function body is not listed as a function
status: open
required_evidence: tested
rationale: Such a line is nearly always a variable, and listing it asks for a requirement link on something that has no behaviour of its own.
origin:
  kind: agent
  ref: 'Maintainer approval, 2026-12-30: "Approve this rule", as an exception to reporting every function'
  approved_by: maintainer
  recorded_at: '2026-12-30T05:44:10Z'
semantic_text: Where Kibi can tell that a declaration is in a function body of a C, C++, Objective-C or Objective-C++ file, it must not list it as a function if it could be a variable built with arguments.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: bbecde33175cbe88eaf000dc379577c86b902839381c867ddfc4c8873c662eb3
semantic_inventory:
  - claim_key: CLAIM-A77696489E99FB75
    claim_text: Where Kibi can tell that a declaration is in a function body of a C, C++, Objective-C or Objective-C++ file, it must not list it as a function if it could be a variable built with arguments
    role: normative
    status: modeled
    span:
      start: 0
      end: 189
logic_claims:
  - CLAIM-A77696489E99FB75
id: REQ-cfamily-local-variables
type: req
---
Where Kibi can tell that a declaration is in a function body of a C, C++, Objective-C or Objective-C++ file, it must not list it as a function if it could be a variable built with arguments.

## Why

Such a line is nearly always a variable, and listing it asks for a requirement link on something that has no behaviour of its own.

## Context

This is an exception to REQ-c-family-declarations, which has every declared function reported.

What could be a variable built with arguments depends on the language. C and Objective-C build no variable that way, so there no declaration could be one: `int f(other_t);`, `size_t g(FILE_t);` or `Lock held(mutex);` in a body can only declare a function and stays listed. A call on its own, such as `CYTHON_UNUSED_VAR(x);` or `PyMem_Free(path);`, is no declaration and is never listed. After a macro that has no `;`, such as `Py_END_ALLOW_THREADS` on the line before, a call reads as a declaration with that macro for its type. It cannot be told from a prototype whose return type stands on its own line, so it stays listed. In C++ and Objective-C++ a typed line can be a variable, as the last two paragraphs say.

Kibi can tell that a declaration is in a function body where it stands in a function, constructor or destructor definition (a function-try-block too), a lambda, or an Objective-C or Objective-C++ method or block, and where gtest's `TEST`, `TEST_F`, `TEST_P`, `TYPED_TEST`, `TYPED_TEST_P`, `GTEST_TEST` or `GTEST_TEST_F` with two arguments opens the body outside an Objective-C `@implementation`. Another body opened by a macro call alone, such as `SECTION(a)`, may as well be a namespace: it counts as a function body only when it holds something a namespace cannot, such as `return`, `if` or `a.run();`, so a local of a body that holds declarations alone stays listed.

In C++ and Objective-C++, a declaration in a body stays listed when it cannot be a variable built with arguments: it says `extern`, returns `void`, takes no parameters, says `const`, `noexcept`, `throw()`, `override`, `&`, `&&` or `-> T` after its parameter list, or has a parameter that is no argument, as `int x` or `T*` is not. An attribute or a comment after the parentheses can follow a variable too and proves nothing.

In C++ and Objective-C++, a prototype such as `int f(other_t);` without `extern` cannot be told from a variable, since `other_t` can name a value, so it is not listed. An edit to it is still judged through the function around it.

## Source

> Maintainer approval, 2026-12-30: "Approve this rule", as an exception to reporting every function.
