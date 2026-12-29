---
"@getkibi/plugin-treesitter": patch
"@getkibi/cli": patch
---

<!-- release: fix -->

**A C or C++ macro that cuts one part of a file apart now leaves only that part unread.** Where the grammar cannot read a part and only the macros in it explain that, the part is left out and reported at its place (`TREESITTER_MACRO_UNREAD`) and the rest of the file is read. A part is left out only when the file reads without it, every declaration read without error outside it is still found with the same locator, and no macro in it is seen to open or close what follows: one named as one of a pair that is not read as a pair, or left unbalanced by a `#define`, or one alone on its line before a closing brace or the end of the file, or two that each start a line with only their arguments after them and declarations between them. A pair that none of these shows is read as written. `kibi check --staged` blocks a change that adds, edits or removes a line at such a place until an impact review is authored, and leaves a change elsewhere in the file to be judged as in any other file. A macro call that only makes a name is no longer listed as one. <!-- test: packages/cli/tests/commands/check-staged-cfamily-macros.test.ts::blocks an edit of the place, outside every declaration -->

### Technical summary

- A macro call that stands where a name does is not reported, and its place is a finding. A definition with a body and no return type, such as a test macro, keeps its name. <!-- test: packages/plugin-treesitter/tests/macro-reading.test.ts::is not listed, and its place is a finding -->
- A function named by a macro call with parameters of its own, as in `void MACRO(name)(int)`, is listed as written, so its prototype joins it and an edit of its body is judged. **This changes locators from 6.0.1:** C++ `UPB_PRIVATE(init)` becomes `UPB_PRIVATE(init)(int)`, and C `UPB_PRIVATE` becomes `UPB_PRIVATE(init)`, so a record with the old title needs the new one. <!-- test: packages/plugin-treesitter/tests/macro-reading.test.ts::is listed as written where parameters follow it -->
- A file stays partly analyzed as a whole where no macro explains a part, or a macro could reach past it, such as one that opens a namespace. <!-- test: packages/plugin-treesitter/tests/macro-reading.test.ts::leaves a file refused where a macro could reach past its part -->
- Without an impact policy a change that only moves a place is not blocked for it; under one the review counts it as changed, and an authored review of the place lets a changed one through. A place that a change edits into the text of another place it deletes counts as moved. <!-- test: packages/cli/tests/commands/check-staged-cfamily-macros.test.ts::lets an authored impact review of the place through -->
- A file reports every such place at its own lines, also past the cap on findings. <!-- test: packages/plugin-treesitter/tests/macro-reading.test.ts::lists each at its own lines, past the cap on findings -->
- Two macros that stand alone around declarations, as a pair defined in a header does, keep the whole file partly analyzed. <!-- test: packages/plugin-treesitter/tests/macro-reading.test.ts::leaves a file refused where two macros could open and close something -->
- A declaration that could also be a macro call is listed and its place reported. <!-- test: packages/plugin-treesitter/tests/macro-reading.test.ts::lists a name that could be either, and reports its place -->
- The type of a `new`, as in `new class Foo`, is a use. <!-- test: packages/plugin-treesitter/tests/cfamily-declarations.test.ts::takes the type of a `new` for a use -->
