---
"@getkibi/plugin-treesitter": patch
"@getkibi/cli": patch
---

<!-- release: fix -->

**A C or C++ class with an annotation macro before its name is listed under its own name.** The grammar reads `class API_EXPORT Widget` as a class `API_EXPORT`, so Kibi listed the macro and not the class or its members' scope. The macro is now read as blank, also beside attributes, `__attribute__`, `__declspec`, `alignas` and a qualified name. A file is read as written where reading past a head would lose a declaration, move it out of its class or namespace or change its signature, or where errors remain and a declaration would gain a class. <!-- test: packages/plugin-treesitter/tests/macro-reading.test.ts::are read past, so the class has its own name -->

**A C or C++ class or enum declared before it is defined is one symbol.** A forward declaration and the definition in the same scope, or several forward declarations, used to share one locator, so each got its position in its name, such as `Foo@2:6`, and the file was `partial`. They are now one symbol, `Foo`, with the lines of each. A use of a type that the file declares in its scope or around it is no longer listed, so an edit of that line is not judged as an edit of the type. Only what the syntax shows to be a use is left out: the type of a parameter, as in `void g(class Foo)`; a type written alone, as in `std::vector<class Foo>`, `sizeof(enum E)` or a cast; the type of a declaration, field or typedef with a declarator and no brace but after an `=`, as in `union U u;`; and the return type of a function definition whose name is not spelled as a macro, whose parameters are each named or of a built-in type and after which no `;` stands. After upgrading, a symbol recorded under a positional name of such a class has to be recorded under the plain name. <!-- test: packages/cli/tests/commands/check-staged-cfamily-class-heads.test.ts::names a class that is also declared forward by its plain name -->

### Technical summary

- A head stays as written where it could as well declare a variable, such as `struct PACKED Name {};`. <!-- test: packages/plugin-treesitter/tests/macro-reading.test.ts::stay as written where they could declare a variable -->
- A head with a directive between `class` and the name, or a forward declaration inside a class or function, stays as written. <!-- test: packages/plugin-treesitter/tests/macro-reading.test.ts::is not read past, which would blank one -->
- Where errors remain, no declaration outside the body of a head read past gains a class. <!-- test: packages/plugin-treesitter/tests/macro-reading.test.ts::keeps its names where the braces of a head are unmatched -->
- A file in which reading past a head would lose a declaration is read as written. <!-- test: packages/plugin-treesitter/tests/macro-reading.test.ts::give way where a declaration would be lost -->
- Two definitions, and another type inside a function or an anonymous namespace, stay apart. <!-- test: packages/plugin-treesitter/tests/cfamily-declarations.test.ts::stays apart from another type, and from another use of the name -->
- A function whose name is followed by template arguments or `<`, such as `struct RES_T get<int>(int)`, is no longer taken for a class head. <!-- test: packages/plugin-treesitter/tests/macro-reading.test.ts::names a function where a parameter list follows -->
- A name that would get a position past the heads counts as lost, so the file is read as written. <!-- test: packages/plugin-treesitter/tests/macro-reading.test.ts::is lost, so the file is read as written -->
- A use of a type that the file does not declare there is listed as before. <!-- test: packages/plugin-treesitter/tests/cfamily-declarations.test.ts::keeps a use where the file declares no such type there -->
- A use is not listed where the file declares its type. <!-- test: packages/plugin-treesitter/tests/cfamily-declarations.test.ts::lists no use of a type that the file declares -->
- A class definition that the grammar reads as a declaration or a function, such as `class Foo FINAL { int a; };`, is not taken for a use, unless a lower-case word with parentheses follows the name and its `;` is not right behind the braces, as in `template <class T> class Foo lockable() {};`. <!-- test: packages/plugin-treesitter/tests/cfamily-declarations.test.ts::keeps a class that the grammar cannot read, wherever it is declared too -->
