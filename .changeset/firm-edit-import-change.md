---
"@getkibi/cli": minor
"@getkibi/agent-core": patch
---

<!-- release: behaviour -->

**The staged check judges a JavaScript or TypeScript import change by the code that uses it.** A change that binds a used name to another module or export now asks for a firm-edit review of the declarations that use it, although none of their own lines changed. For a record that stands for a whole file, reordering imports or adding or removing imports nothing uses asks for no review, and the check notes it as `firm_edit_import_only_skipped`.

Technical summary:

- A firm-edit receipt of a JS or TS declaration now records `importsHash`, a hash of what the imported names its code uses stand for. Where a change swaps such a name, a receipt without the current hash is stale, including one recorded by an earlier release.
- For declarations, a name imported only as a type is not counted. Neither is a name the file declared at its top level before and imports now: that is a move, and its callers are asked nothing.
- A top-level `const`, `let` or `var` that takes a module or one of its exports by name from `require` or `await import` (`x = require("m")`, `{ a, b: c = d } = await import("m")`, `x = require("m").y`) counts as an import for declarations. For a whole-file record those lines are ordinary code.
- A swapped name is reported even when the side-effect imports change in the same commit. For a whole-file record, a change to the side-effect imports, to the type of a used name or to a comment inside an import statement counts as an edit of the file.
- Other languages, and a file the TypeScript parser cannot read cleanly, are judged as before. <!-- test: packages/cli/tests/consumer/firm-edit-comment-only.test.ts::other languages keep comparing every line -->
