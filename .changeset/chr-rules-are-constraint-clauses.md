---
"@getkibi/plugin-treesitter": patch
"@getkibi/cli": patch
---

<!-- release: fix -->

**CHR rules belong to their constraints.** Kibi no longer reports `<=>/2` or `==>/2` as predicates for CHR rules. Each rule is now a clause of every constraint in its head, so a requirement link goes on the constraint and an edit to its rules is judged by that link. <!-- test: packages/plugin-treesitter/tests/broad-catalog.test.ts::reads CHR rules as clauses of the constraints in their heads --> <!-- test: packages/cli/tests/commands/check-staged-chr-rules.test.ts::asks for review of both constraints when their shared rule changes --> A program that defines `<=>` or `==>` as its own operators, without CHR, is read as before. <!-- test: packages/plugin-treesitter/tests/broad-catalog.test.ts::keeps a program's own <=> and ==> operators outside CHR --> An edit to a predicate's clause is no longer lost when another predicate's clauses surround it. <!-- test: packages/cli/tests/commands/check-staged-chr-rules.test.ts::asks for review of an interleaved predicate whose own clause changes -->
