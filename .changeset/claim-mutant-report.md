---
"@getkibi/core": patch
"@getkibi/cli": minor
---

`kibi coverage` now reports the mutants of each typed numeric or set claim beside its edge cases: the claim as a slightly wrong requirement would read it, such as "at most 5" read as "fewer than 5" or "exactly 5". Each mutant is equivalent, killed by a linked scenario, or survived, and a survivor names the value and expected outcome of the scenario that would tell it apart, so the scenario a suite is missing shows up even when every edge case is covered. The report changes no proof status.

The cases proof stage gains a `mutants` field with `summary` (generated, equivalent, killed, survived) and `survivors`, and `kibi coverage --cases` prints them. Mutants come from relational operator swaps, the bound moved by one, set operator swaps and dropped set members; equivalence is decided exactly over a candidate set that separates every pair of claims, vacuous mutations and repeats are dropped, and claims proved by a fresh certificate are skipped. The new `claim_mutants.pl` module joins the Prolog mutation-testing lane at 100%.
