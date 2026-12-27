---
"@getkibi/plugin-treesitter": patch
"@getkibi/cli": patch
"@getkibi/plugin-sdk": minor
"@getkibi/agent-core": patch
---

<!-- release: fix -->

**CHR rules belong to their constraints.** Kibi no longer reports `<=>/2` or `==>/2` as predicates for CHR rules. Each rule is now a clause of every constraint in its head, so a requirement link goes on the constraint and an edit to its rules is judged by that link. <!-- test: packages/plugin-treesitter/tests/broad-catalog.test.ts::reads CHR rules as clauses of the constraints in their heads --> <!-- test: packages/cli/tests/commands/check-staged-chr-rules.test.ts::asks for review of both constraints when their shared rule changes --> A program that defines `<=>` or `==>` as its own operators, without CHR, is read as before. <!-- test: packages/plugin-treesitter/tests/broad-catalog.test.ts::keeps a program's own <=> and ==> operators outside CHR -->

**Interleaved clauses are judged by their own declaration.** Where the clauses of Prolog predicates or Elixir functions stand between one another, `kibi check --staged` now asks only for the declaration whose clause you changed, not also or instead for one whose clauses surround it. <!-- test: packages/cli/tests/commands/check-staged-chr-rules.test.ts::asks only for the predicate whose interleaved clause changes --> <!-- test: packages/cli/tests/commands/check-staged-chr-rules.test.ts::asks only for the Elixir function whose interleaved clause changes --> This holds for a clause you add or remove too. <!-- test: packages/cli/tests/commands/check-staged-chr-rules.test.ts::asks only for the predicate that gains or loses an interleaved clause -->

**Reviews stay current.** An edit to another declaration's clause standing between a predicate's own keeps the review of that predicate's firm code. <!-- test: packages/cli/tests/commands/check-staged-chr-rules.test.ts::keeps a review through an edit of a clause standing between a predicate's own --> The agent hooks read such a review the same way. <!-- test: packages/vibe/tests/guard.test.ts::a review lets the retry through when other clauses stand between the reviewed ones --> A review recorded before the upgrade is asked for once more when it is for a predicate or function of several clauses with another declaration's lines between them. <!-- test: packages/agent-core/tests/firm-edit-review.test.ts::is not the review of the whole span an earlier release recorded -->

Technical summary: a `kibi.symbol-extractor.v2` symbol may carry `clauses`, the lines of each of its clauses; a symbol written in one piece omits it, and a plugin that sends none behaves as before. <!-- test: packages/plugin-sdk/tests/validate-v2-contract.test.ts::clause ranges are sorted, apart, inside the symbol and bounded -->
