---
"@getkibi/cli": minor
---

<!-- release: behaviour -->

**Typed claims from bounded values, units and exact identifiers.** A typed value from `kb_model_requirement` uses the keys the semantic advisor suggests for the same sentence, apart from a leading article in the subject key of a scalar claim; retention and enabled/disabled keep the modeler's own keys, and the modeler takes no expiry claim and no generic `count` or cap claim, such as the one for `at most 3 sessions`. Neither gives a typed claim for an ambiguous data size such as `KB` or `Mb`, and `upsert` can now refuse a requirement whose typed bound contradicts a stored one, also across units such as seconds and ms. <!-- test: packages/cli/tests/commands/semantic-advisor.test.ts::upsert refuses a time bound that contradicts one in another unit -->

The new typed patterns read nothing from a sentence that holds a condition word such as `if`, `when` or `except`, opens with a preposition (`On failure, …`, `In tests …`; `at most` and `at least` excepted), starts with a label (`Production:`, `R1:`), or has a subject with a comma (other than between listed values, as in `in GBP, ILS and ZAR`), an opening quantifier or `-ly` adjective or adverb (`Most`, `Typically`, `Daily`), a later article (other than after `of`, `all` or `both`), a preposition other than `of` (`in production`, `for admins`, `per tenant`, `in ms`) or a relative pronoun; a `reported as` sentence may have the last two. `kb_model_requirement` also takes no string or number from such a sentence through the advisor's older shapes. <!-- test: packages/cli/tests/commands/semantic-advisor.test.ts::states no typed claim for a condition, a description or a trailing zero -->

The advisor's older shapes (set, expiry, comparative, latency, retention, enabled and count claims) still read such sentences, and the modeler's retention, enabled and set claims are unaffected.

### Technical summary

- `typed-claim-rules.ts` reads comparative bounds with units, exact numbers (negative, comma-grouped and decimal), unquoted identifiers and paths, and modal-bounded cardinality where no count rule applies, such as `hold at most 10 MB` (`hold_size`).
- A time or data-size unit is only in the claim's `unit`, never in its property key; characters, words, pixels, months, years and percent keep their suffix.
- When the claim's subject or property key has the word `version`, a dotted decimal is not read as a number; integer versions are. Elsewhere `3.11` is read as the number 3.11.
- A unitless decimal ending in zero, such as `3.10` or `2.0`, gives no claim whatever the subject.
- After `be`, a value whose last hyphenated part reads as a quality (`-ed`, `-able`, `-ant`, `-ent`, `-ive`, `-ready`, `-valid` and the like, such as `AES-256-encrypted`) is not read, unless it has a `/`. Three or more lowercase letter-only words, such as `branch-store-not-compiled`, are read as a code. A two-word name such as `build-agent` is skipped. <!-- test: packages/cli/tests/commands/semantic-advisor.test.ts::upsert accepts two qualities of one file name noun -->
- After `be`, any other hyphenated value with no `.`, `_`, `:` or `/` is read only when the subject's last noun names an identifier (id, identifier, code, slug, command, version, rule, name, key, tag, step, fence, folder, file) and the value has a digit, or has three parts and a property key other than `value`, such as `source-path-dangling`. After `default to` or `reported as` it is read as written. <!-- test: packages/cli/tests/commands/semantic-advisor.test.ts::upsert accepts two hyphenated qualities of one subject -->
- `strict-rules.ts` keeps its order: its own shapes (set claims first), then exact typed values, then count rules, then typed bounded cardinality. So the advisor still reads `The palette must have exactly 3 colors.` as `colors | count eq 3`, and `kb_model_requirement` leaves that sentence unstructured, as before.
- A bounded size or duration keeps its verb in the key (`hold_size`, `evict_size`), so different quantities do not contradict. <!-- test: packages/cli/tests/commands/semantic-advisor.test.ts::upsert compares bounded sizes of one verb only -->
- `kb_model_requirement` takes no `_cap` claim, and an `active_count` claim only from one affirmative clause with one modal.
- Data-size symbols are case-sensitive and written as `units.pl` knows them (`B`, `kB`, `MB`, `GB`, `TB`, `KiB`, `MiB`, `GiB`, `TiB`); spelled words keep their words (`megabytes`).
- The typed patterns read no number from a sentence that says `expire`, `expiry` or `expiration`, no time bound from a verb ending in `for`, `in`, `after` or `within` (`run for no fewer than 10 minutes`), and no number with a unit written with three digits after a dot (`1.000 MB`).
- The typed patterns read no number from an integer with a leading zero (`0600`, `02134`), no numeric range, and no choice around a slash: two parts are a path only with a leading `/` or `.`, a trailing `/`, a `:` or a file extension. Three or more parts are read as a path unless they are all plain words.
- Typed patterns are read before the count rules, so some count claims become typed ones: `The password must be at least 12 characters.` gives `password | value_chars gte 12`, not `characters | count gte 12`.
- Some older shapes abstain where they used to read a wrong value: a negated subject (`No timeout …`, `Not every upload …`), a number too large to hold exactly, a unitless decimal ending in zero, a dotted version, a subject with no Latin letters or digits, `nothing` or `nobody` in an expiry subject, and a data size read as a thing to count (`at most 100 MB` no longer gives `mb count`).
- The advisor's count rules accept comma-grouped integers, so `1,200` and `1200` read alike.
