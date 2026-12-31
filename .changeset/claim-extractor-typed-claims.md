---
"@getkibi/cli": minor
---

<!-- release: new -->

**Typed claims from bounded values, units and exact identifiers.** A typed claim from `kb_model_requirement` is the one the semantic advisor suggests for the same sentence, except that the modeler takes no generic `count` or cap claim, such as the one for `at most 3 sessions`. Neither gives a typed claim for an ambiguous data size such as `KB` or `Mb`. <!-- test: packages/cli/tests/commands/semantic-advisor.test.ts::model-requirement extracts modal-bounded lte limits, numeric units, and exact identifiers -->

### Technical summary

- `typed-claim-rules.ts` reads comparative bounds with units, exact numbers (negative, comma-grouped and decimal), unquoted identifiers and paths, and modal-bounded cardinality where no count rule applies, such as `at most 10 MB` (`max_mb`).
- `strict-rules.ts` keeps its order: its own shapes (set claims first), then exact typed values, then count rules, then typed bounded cardinality. So the advisor still reads `The palette must have exactly 3 colors.` as `colors | count eq 3`, and `kb_model_requirement` leaves that sentence unstructured, as before.
- `kb_model_requirement` takes no `_cap` claim, and an `active_count` claim only from one affirmative clause with one modal.
- Data-size symbols are case-sensitive and written as `units.pl` knows them (`B`, `kB`, `MB`, `GB`, `TB`, `KiB`, `MiB`, `GiB`, `TiB`); spelled words keep their words (`megabytes`).
- No claim is read from a numeric range, a choice between two words, a hyphenated adjective, a number too large to hold exactly, a negated subject, or a subject with no Latin letters or digits.
- The advisor's count rules accept comma-grouped integers, so `1,200` and `1200` read alike.
