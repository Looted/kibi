---
"@getkibi/cli": patch
---

<!-- release: fix -->

**A TypeScript file that declares a value and a type of one name no longer stops every commit.** `kibi check --staged` refused any commit that staged such a file (the `const User = z.object(...)` plus `type User = z.infer<typeof User>` pair, or a class merged with an interface) with "Ambiguous declaration locator", and nothing the person could do short of renaming one of them let the commit through. The pair is now one declaration: a symbol record titled with the name covers both, and a name with no record is judged like any other new symbol.

Technical summary: `symbolsFromAnalysis` in `traceability/symbol-extract.ts` accepts two declarations of one locator when exactly one is a `type` or `interface`; every other duplicate still throws, since an authored identity cannot be given to both.
