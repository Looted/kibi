# Qualified language catalog

The source-analysis host uses the same v2 contract for every parser. Language
classification identifies a supported syntax or an explicit file-level scope;
it does not grant requirement ownership or executable proof. The installed
Tree-sitter package supplies its grammars and queries offline. It never runs
the analyzed program, a compiler, or Terraform.

## Analysis scope

| Input | Qualified scope | Explicit limits |
| --- | --- | --- |
| JavaScript, TypeScript, JSX, TSX | Existing builtin exported declarations | Historical export scope; private helpers are not a complete runtime inventory |
| Python | Classes, functions, methods and nested declaration locators | Decorators, metaclasses and `exec` remain partial |
| Go | Functions, receiver methods and declared types | Syntax inventory, without compiler type resolution |
| Rust | Modules, types, traits and methods | Macro invocations remain partial; no expansion |
| Java | Packages, nested types, constructors and methods | Signatures preserve source spelling, without type equivalence or generic substitution |
| C# | Namespaces, types, constructors, finalizers, methods and properties | Syntax inventory, without compiler type resolution |
| PHP | Mixed HTML/PHP declarations, namespaces and methods | Includes, dynamic evaluation and duplicate declarations remain partial |
| C, C++ | Declared types, functions, methods, prototypes, C++ destructors and overloads | Includes, conditional compilation, macros and unresolved collisions remain partial. In a C++ function body, `T name(argument);` is taken for a variable and not listed, unless `extern`, a `void` result, `const`, `noexcept`, `override`, `&`, `&&` or `-> T` after the parameter list (not an attribute) or a parameter that is no argument shows a prototype, so `Widget w(Widget());` is left out. gtest's test macros with two arguments open a function body; in a body opened by another macro call alone, such as `SECTION(a)`, such a local stays listed unless the body holds something a namespace cannot. In C, every declaration in a body is a prototype and stays listed, also one that a macro without `;` on the line before makes of a call |
| Bash | Explicit Bash functions | Other shell dialects have file-level scope; dynamic evaluation, sourcing and conditional definitions remain partial |
| Ruby | Modules, classes and explicit methods | Dynamic method APIs and redefinitions remain partial |
| GDScript | `class_name`, inner classes, functions and methods, signals, named enums, and constants of the script and its classes | A signal added by `add_user_signal()` on the script itself remains partial; variables, lambdas and function-local constants are not symbols |
| Kotlin | Classes, interfaces, objects, companion objects, enum classes and their entries' members, functions and methods, extension functions and properties, top-level and member `val`/`var`, type aliases | Declarations inside expressions and function bodies are not symbols; context receivers are not read and make the file partial |
| Swift | Classes, structs, enums, actors, extensions, protocols and their requirements, functions, macros, initializers, subscripts, properties, type aliases | Declarations inside statements, closures and function bodies are not symbols; `deinit` is not a symbol; `#if` is not evaluated |
| Dart | Classes, mixins, enums, extensions, extension types, functions, methods, getters, setters, constructors, top-level variables, typedefs | Fields and local functions are not symbols |
| Lua | Global and local functions, `M.f` and `M:f`, functions assigned to names and table fields, including global and module functions a function body defines | What is stored under a local, a parameter or `self` of a function is not a symbol; a function stored under a computed key is reported as partial. Tables are read where they reach a name; `setup({ ... })` as a statement is not |
| Scala | Classes, objects, traits, enums, enum cases with parameters, givens with a name, defs, vals and vars, types, extension methods | Declarations inside expressions and `def`, `val` or `var` bodies are not symbols; plain enum cases are not symbols |
| Elixir | Modules, protocols, implementations, structs, one `name/arity` symbol per function, macro, guard or delegate, and types and callbacks | A name, protocol or target built with `unquote` or an attribute, code evaluated into a module, and `__using__` or `@before_compile` macros that quote definitions, are reported as partial; quoted code is not read |
| PowerShell | Functions, filters, classes, class methods and properties, enums, and `global:` or `script:` functions a function body defines | Other nested functions are not symbols; `Invoke-Expression` of declaring text and writes, copies and renames on the `function:` drive are reported as partial; script block contents are local |
| Zig | Functions, methods of containers bound to a constant or returned by a type function, constants that declare a type, tests | Other constants, fields and function-local declarations are not symbols |
| Objective-C | Classes, categories, protocols, methods by their whole selector, properties, C functions, structs, enums including `NS_ENUM` and `NS_OPTIONS`, typedefs | `@class` and `@protocol X;` are uses; other macros are not expanded. As in C, a declaration in a body stays listed |
| Objective-C++ | What the C++ and the Objective-C readers list | As for C++ and Objective-C. A macro with a body is listed as in C++, such as `TEST(Suite, Name) {}`, except inside `@implementation`, where one with nothing before its name is reported as in Objective-C |
| SWI-Prolog | One symbol per predicate (`name/arity`, `name//arity` for DCG rules) spanning its PlDoc block through its last clause; plunit units and tests in `.plt` files and `begin_tests`/`end_tests` blocks | Module qualification follows the file's `:- module` directive; directives, `term_expansion` output and clauses built at run time are not symbols |
| Terraform, HCL | Static labeled root blocks; Terraform local attributes | Structural records do not imply executable functions; unsupported or dynamic labels and nested blocks remain uncovered |
| SQL, HTML, CSS, JSON, YAML | File-level documents | No symbol extraction or executable-proof substitution |
| Unknown formats | Explicit unsupported analysis | Files stay in the change inventory and require the configured file-review policy |

`ok` describes the qualified syntactic forms for the supplied bytes. It does
not establish complete language semantics, runtime declarations, a call graph,
or requirement correctness. Parse damage, resource limits and unresolved
identity remain visible in the result.

## Deterministic classification

An explicit language hint, a recognized extension and a bounded shebang are
source signals. Conflicting signals remain explicit; the host does not execute
a shebang to identify its interpreter. Extensionless scripts can use recognized
Python, Ruby, Bash or Node interpreters. Unknown interpreters remain file-level.
Bounded `env -S` parsing recognizes environment assignments, `-i`, and `-u`
with its operand; unknown options do not authorize interpreter execution or
silently select a parser.

C, C++, Objective-C and Objective-C++ share `.h`, so without a language hint
the header's content decides. The host reads at most
the first 64 KiB: a construct only C++ has selects C++, otherwise an
`@interface`, `@implementation` or `@protocol` selects Objective-C unless the
header tests `__OBJC__`, and otherwise it is C. A header with both a construct
only C++ has and such a declaration is Objective-C++. `.pl` alone is ambiguous between
Perl and Prolog: without a hint or shebang, the host reads at most the first
64 KiB and selects a language only when the leading lines match Prolog syntax
and not Perl syntax, or the reverse. Perl stays file-level; `.plt` is always
Prolog test source. A `.sh` suffix alone does
not identify a shell dialect. The direct Bash plugin can parse its documented
Bash subset, while the host requires a Bash signal before selecting that parser.

Callable locators in languages with overloads include supported signatures so
adding an overload does not rename an existing declaration. Source-local
suffixes preserve distinct ambiguous candidates; they do not authorize identity
transfer. Authored KB IDs remain independent of parser locators.

## Package and license qualification

The package's `catalog.json` pins source commits, versions, parser ABI,
registry integrity, asset digests and query provenance. `integrity.json` covers
the shipped package files, and `SBOM.spdx.json` maps the qualified components.
`THIRD_PARTY_NOTICES.md` and `licenses/` preserve full license texts. The HCL
grammar is Apache-2.0; the other grammar and runtime components are MIT. Kibi
retains AGPL-3.0-or-later.

## Adding a language

1. Pin the upstream grammar, scanner and query sources and inspect their exact
   licenses. Identify the prebuilt WASM provenance and supported parser ABI.
2. Add the asset and catalog metadata with hashes, notices, license texts and
   an SBOM entry. Keep runtime downloads and consumer toolchains unnecessary.
3. Define qualified declarations, containers, stable locators and uncovered
   constructs. Add damaged syntax and independent identity fixtures.
4. Test the shared host dispatch and an installed consumer's actual ownership
   failure and repair. Keep unsupported files visible and preserve v1 behavior.
5. Review the executable closure before regenerating integrity and host approval.
   Test Node and Bun, relocated installation, concurrent worktrees and measured
   resource costs. A green parser test alone is insufficient qualification.

This catalog adds analysis capabilities. Impact-policy migration, protected PR
checks and optional LSP are separate deliveries; catalog installation does not
activate a new blocking policy or a language server.
