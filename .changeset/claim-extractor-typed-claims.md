---
"@getkibi/cli": minor
---

<!-- release: new -->

**Deterministic typed claim extraction for bounded limits, units, and exact identifiers.** `kb_model_requirement` and the semantic advisor now extract modal-bounded cardinality clauses (`at most N` as `lte`, `at least N` as `gte`, `exactly N` as `eq`) with semantic property keys, comma-formatted and decimal numbers with preserved `unit` metadata, and unquoted exact code/path identifiers (`shall be`, `default to`, `reported as`). <!-- test: packages/cli/tests/commands/semantic-advisor.test.ts::model-requirement extracts modal-bounded lte limits, numeric units, and exact identifiers -->

### Technical summary

- Added `packages/cli/src/operations/semantic-advisor/typed-claim-rules.ts` (`detectTypedStrictSuggestion`) covering comparative bounds with units, exact numeric values (including comma-formatted integers, decimals, and canonicalized units), unquoted exact identifier/path values (`reported_code` for `be reported as`, compound head-noun qualification for generic nouns such as `version`, `file`, `fence`, `id`, `code`, `command`, `rule`, `limit`), and modal-anchored bounded cardinality (`at most` -> `lte` with `max_<resource>`, `at least` -> `gte` with `min_<resource>`, `exactly` -> `eq` with `<resource>_count`), rejecting post-modal negations (`not`, `never`, `no longer`, `n't`), mid-sentence conditionals (`if`, `when`, `whenever`, `unless`), and multi-modal clauses while stripping leading determiners (`the`/`a`/`an`/`each`/`every`).
- Guarded `everyMember` in `strict-rules.ts` against multi-clause subjects containing modal verbs, and wired `detectTypedStrictSuggestion` ahead of `detectCountStrictSuggestion`.
- Updated `extractRequirementClaim` in `requirement-modeler.ts` to promote typed strict claims (excluding unanchored generic `count` fallbacks) and forward `unit` through `SemanticClaim` into `buildPropertyFactFields` in `strict-modeling.ts`.
