---
"@getkibi/cli": minor
---

<!-- release: behaviour -->

**Typed claims from bounded values, units and exact identifiers.** A typed claim from `kb_model_requirement` is the one the semantic advisor suggests for the same sentence, except that the modeler takes no generic `count` or cap claim, such as the one for `at most 3 sessions`. Neither gives a typed claim for an ambiguous data size such as `KB` or `Mb`, and `upsert` can now refuse a requirement whose typed bound contradicts a stored one, also across units such as seconds and ms. <!-- test: packages/cli/tests/commands/semantic-advisor.test.ts::upsert refuses a time bound that contradicts one in another unit -->

A conditional or scoped sentence, such as `In tests, …` or `… when offline`, no longer gives a typed claim in either, including the latency, comparative and quoted-value shapes. A waypoint sentence that names its machine with `In the billing flow, …` keeps its claim. <!-- test: packages/cli/tests/commands/semantic-advisor.test.ts::states no typed claim for a condition, a description or a trailing zero -->

### Technical summary

- `typed-claim-rules.ts` reads comparative bounds with units, exact numbers (negative, comma-grouped and decimal), unquoted identifiers and paths, and modal-bounded cardinality where no count rule applies, such as `hold at most 10 MB` (`hold_size`).
- A time or data-size unit is only in the claim's `unit`, never in its property key; characters, words, pixels, months, years and percent keep their suffix.
- A version written with a dot is never read as a number.
- A unitless decimal ending in zero, such as `3.10` or `2.0`, gives no claim whatever the subject.
- A hyphenated value with no `.`, `_`, `:`, `/` or digit is read only after `default to` or `reported as`, or when it has three parts, such as `source-path-dangling`, and the subject names a property of its own.
- `strict-rules.ts` keeps its order: its own shapes (set claims first), then exact typed values, then count rules, then typed bounded cardinality. So the advisor still reads `The palette must have exactly 3 colors.` as `colors | count eq 3`, and `kb_model_requirement` leaves that sentence unstructured, as before.
- A bounded size or duration keeps its verb in the key (`hold_size`, `evict_size`), so different quantities do not contradict. <!-- test: packages/cli/tests/commands/semantic-advisor.test.ts::upsert compares bounded sizes of one verb only -->
- `kb_model_requirement` takes no `_cap` claim, and an `active_count` claim only from one affirmative clause with one modal.
- Data-size symbols are case-sensitive and written as `units.pl` knows them (`B`, `kB`, `MB`, `GB`, `TB`, `KiB`, `MiB`, `GiB`, `TiB`); spelled words keep their words (`megabytes`).
- No claim is read from a numeric range, a choice between two words, a hyphenated description, a number too large to hold exactly, a negated subject, or a subject with no Latin letters or digits.
- The advisor's count rules accept comma-grouped integers, so `1,200` and `1200` read alike.
