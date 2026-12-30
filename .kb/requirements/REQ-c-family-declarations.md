---
title: What Kibi reads as declarations in C, C++, C# and Objective-C
status: open
firmness: firm
required_evidence: tested
semantic_text: 'In C, C++, C# and Objective-C files, Kibi must report the types, functions and methods declared in every #if branch.'
rationale: A declaration that is left out of an analysis reported as complete cannot carry a requirement link, and an edit to it goes unjudged.
origin:
  kind: agent
  ref: 'Maintainer approval, 2026-12-26: "Approve the rule". The approved rule is "In C, C++, C# and Objective-C files, Kibi must report the types, functions and methods declared in every #if branch. A macro it cannot read must be reported as partly analyzed and must block a commit only when the commit changes that place." This requirement records its first sentence, for Objective-C files too.'
  approved_by: maintainer
  recorded_at: '2026-12-26T20:41:25.654Z'
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 91875538543976c0bd187828c3d56316ec66f7b2b42b8255078acba5aa5fbe75
semantic_inventory:
  - claim_key: CLAIM-05A3BCF82E7EB976
    claim_text: 'In C, C++, C# and Objective-C files, Kibi must report the types, functions and methods declared in every #if branch'
    role: normative
    status: modeled
    span:
      start: 0
      end: 115
logic_claims:
  - CLAIM-05A3BCF82E7EB976
id: REQ-c-family-declarations
type: req
approval_ref: 'Maintainer approval, 2026-12-26: "Approve the rule". The approved rule is "In C, C++, C# and Objective-C files, Kibi must report the types, functions and methods declared in every #if branch. A macro it cannot read must be reported as partly analyzed and must block a commit only when the commit changes that place." This requirement records its report of the types, functions and methods declared in every #if branch of C, C++ and C# files.'
---
In C, C++ and C# files, Kibi must report the types, functions and methods declared in every #if branch.

## Why

A declaration that is left out of an analysis reported as complete cannot carry a requirement link, and an edit to it goes unjudged.

## Context

A file that does not parse as written, with conditionals that cut its syntax apart, is read several times. A conditional with a branch that cannot stand alone is chosen, and so are an inner and an outer conditional that test the same name, unless the inner one holds only words that are in no locator. There is a reading for every way the conditions of the chosen conditionals can come out, tied where each tests one name. One whose branches hold only words that are in no locator (modifiers, attributes, access labels, list entries) takes one branch a reading. Any other keeps every branch those choices leave possible. A branch that is in no reading is a finding at its place. The conditions are read in at most 32 combinations, over at most 800,000 characters and 150,000 syntax nodes in all, of conditionals nested at most 64 deep; a file with `#if 0` branches can be read up to three times, each within those limits.

In C and C++ a class, struct, union or enum and its forward declarations in one scope are one symbol with the lines of each, as a prototype and its function are. Two definitions stay apart, as do a type named inside a function or an anonymous namespace and the one outside it. A use is a mention without a body that the syntax shows to be one, such as a parameter's type, a type argument or a declaration with a declarator: it is not listed where the file declares that name in its scope or one around it. A forward declaration is a mention that is no use and names no declarator. A mention that may be a class definition the grammar misreads is neither and stays listed, unless a lower-case word with parentheses follows the name and its `;` is not right behind the braces, as in `template <class T> class Foo lockable() {};`.

In C and C++, what is read past the annotation macros of a class head is REQ-cfamily-class-heads's, a name taken for a macro call is REQ-cfamily-macro-calls's, and what is read where a macro keeps a part from parsing is REQ-cfamily-macro-containment's.

Objective-C files are read as C is: `.m` files, and `.h` headers that declare a class or protocol, have no construct only C++ has and do not test `__OBJC__`. A class is one symbol with its `@interface` and its `@implementation`, a category is `Class(Category)`, a protocol is `protocol.Name`, a method is named by its whole selector, with `+` or `-` only where the class has both, and a property and the getter written for it are one symbol. `@class` and `@protocol X;` are uses. The annotation, nullability and enum macros of the Apple headers are read for what they mean.

In a function body, a declaration that could be a variable built with arguments is not reported: REQ-cfamily-local-variables is the exception to this statement and says when.

Not covered yet:

- Vouching for every `#if` branch. A C or C++ file with conditional compilation is reported as partly analyzed, except for include guards, C++ `extern "C"` guards, `#if 0` blocks with no `#else` or `#elif` that read as code and, in a file read several times, conditionals whose branches hold only words that are in no locator. A C# file is reported as partly analyzed when two declarations get the same locator, when a `#if false` branch cannot be read, when conditions cannot be tied, when a combination of branches does not parse, when a branch is in no reading, when a limit stopped the readings or when it has a syntax error. In any of the three languages a file that needs more readings than one analysis makes, or in which a branch parses in no reading, can miss declarations; it can list one of no build where the build ties conditions that are read as independent.
- C# `@"..."` and `"""` strings: the reader of directives takes a line of one that starts with `#` for a directive, and a `/*` in one hides the directives after it.
- Declarations that only a macro's expansion makes.
- Limiting a block to the place of every macro Kibi cannot read. Kibi can still report a whole file as partly analyzed for a macro that may open or close something around other lines, and for a part that does not parse where no macro explains it.
- Some declarations inside a function body: unions, aliases, typedefs of a pointer, array or function type, and C# local functions. Naming them would make many files partly analyzed, because such names repeat across functions, and would put line numbers in locators, which break when code moves. An edit to one is still judged through the function around it, so nothing goes unjudged.

## Why this changed

The earlier draft listed kinds of declaration and also promised C# events, indexers and unchanged locators, none of which was approved. The approved rule states what must be reported, so this requirement records that rule in place of the draft.

## Source

> Maintainer approval, 2026-12-26: "Approve the rule". The approved rule is "In C, C++, C# and Objective-C files, Kibi must report the types, functions and methods declared in every #if branch. A macro it cannot read must be reported as partly analyzed and must block a commit only when the commit changes that place." This requirement records its report of the types, functions and methods in every #if branch of C, C++ and C# files.