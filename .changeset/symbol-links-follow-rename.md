---
"@getkibi/cli": patch
"@getkibi/runtime": patch
---

<!-- release: new -->

**Requirement links follow a renamed function.** When a commit renames a linked function, class, method or constant and leaves its definition otherwise unchanged, `kibi sync` moves the symbol record to the new name and prints one line for each record it moved, so the requirements keep pointing at the code that carries them.

The record keeps its id, links and history; only its `title` (and its `sourceFile`, when Git moved the file) changes in `.kb/symbols.yaml`, which is then ready to commit. A rename is moved only when it is one-to-one: the old definition, read from the file's recent history with the old name written as the new one, must equal exactly one unrecorded declaration of the file now, which also covers helpers renamed in the same commit, linked or not: every declaration the old version had and the new one lacks is compared, and each rename found is written into the old texts of the rest until a round finds nothing new, so a function whose body changed only because it calls renamed helpers keeps its links. The names are also paired across every source file the change touches (committed range and working tree), nested and unexported functions, constants, classes, methods and function-valued properties included, so a caller of `repo.countX(` in one file follows a helper renamed inside a factory in another. A definition that changed as well, or two new names that fit one old definition, leave the record as it was.

Technical summary: `detectDeclarationRenames` in `traceability/symbol-rename.ts` compares normalized declaration text; `moveRenamedSymbolLinks` in `commands/sync/symbol-renames.ts` reads earlier versions with `git show`, resolves moved files with `git diff -M` and `git log -M`, and rewrites the manifest block in place. Plain `kibi sync` runs it before the manifest is hashed; a compile-only or validate-only sync does not.
