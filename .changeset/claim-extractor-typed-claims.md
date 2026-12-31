---
"@getkibi/cli": minor
---

<!-- release: new -->

**Typed claims from bounded limits, units and exact identifiers.** `kb_model_requirement` and the semantic advisor read the same strict claim from a sentence, including count limits such as `at most 3 sessions` as `lte`. They give no typed claim for an ambiguous data size such as `KB` or `Mb`. <!-- test: packages/cli/tests/commands/semantic-advisor.test.ts::model-requirement extracts modal-bounded lte limits, numeric units, and exact identifiers -->

### Technical summary

- `typed-claim-rules.ts` reads comparative bounds with units, exact numbers (negative, comma-grouped and decimal), unquoted identifiers and paths, and modal-bounded cardinality whose resource is a unit (`max_<unit>`, `min_<unit>`, `<unit>_count`).
- `strict-rules.ts` keeps its order: its own shapes (set claims first), then exact typed values, then count rules, then typed bounded cardinality. So `The palette must have exactly 3 colors.` stays `colors | count eq 3`.
- Data-size symbols are case-sensitive and written as `units.pl` knows them (`B`, `kB`, `MB`, `GB`, `TB`, `KiB`, `MiB`, `GiB`, `TiB`); spelled words keep their words (`megabytes`).
- No claim is read from a numeric range, a choice between two words, a hyphenated adjective, a number too large to hold exactly, a negated subject, or a subject with no Latin letters or digits.
- The count rules accept comma-grouped integers, so `1,200` and `1200` read alike.
- `kb_model_requirement` takes a count claim only from one affirmative clause with one modal before the bound.
