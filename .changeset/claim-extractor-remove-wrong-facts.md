---
"@getkibi/plugin-builtin": patch
"@getkibi/cli": patch
---

<!-- release: fix -->

**Fewer spurious strict-property facts from requirement prose.** Requirement analysis no longer fires `numeric_cardinality` on bare numbers such as status codes, version tags, hashes, or issue references, and `kb_model_requirement` downgrades unmatched modal clauses with seven or more predicate words to a review observation instead of emitting degenerate sentence-length boolean facts. <!-- test: packages/cli/tests/commands/semantic-advisor.test.ts::ignores bare numeric references and question cues while flagging modal-free normative prose --> <!-- test: packages/cli/tests/commands/semantic-advisor.test.ts::model-requirement downgrades long unmatched polarity clauses to fallback while preserving retention and enabled keys -->

### Technical summary

- Tightened `numeric_cardinality` in `@getkibi/plugin-builtin` (`detectSignals`) to require an explicit comparator/bound prefix, modal exact numeric value (`shall be <number>`), numeric range (`between <a> and <b>`), or a unit/count noun, restored version-bound and `maximum/minimum of` cues in `numeric_threshold`, and extended `normative_modal` with modal-free invariant cues (`never`, `always`, `do not`, `does not`) while stripping question sentences so interrogatives are not flagged. <!-- test: packages/cli/tests/commands/semantic-advisor.test.ts::ignores bare numeric references and question cues while flagging modal-free normative prose -->
- Guarded `extractHeuristicClaim` polarity fallback in `packages/cli/src/operations/modeling/requirement-heuristics.ts` at 6 normalized tokens (`MAX_POLARITY_PREDICATE_TOKENS = 6`), routing longer unmatched predicates to `buildFallbackClaim` (`0.69` confidence review artifact) while keeping existing `Retention Days`/`Months`/`Years` and `enabled`/`disabled` heuristic property keys intact for backward compatibility. <!-- test: packages/cli/tests/commands/semantic-advisor.test.ts::model-requirement downgrades long unmatched polarity clauses to fallback while preserving retention and enabled keys -->
- Extended `strictAdvisorClaim` in `packages/cli/src/operations/modeling/requirement-modeler.ts` to promote `expiry_<unit>` rules (including modal expiry clauses with trailing `of idle time` / `of inactivity`) alongside set and pattern rules, stripping leading determiners (`the`/`a`/`an`/`each`/`every`) from strict advisor subject keys. <!-- test: packages/cli/tests/commands/semantic-advisor.test.ts::model-requirement downgrades long unmatched polarity clauses to fallback while preserving retention and enabled keys -->
