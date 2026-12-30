---
"@getkibi/cli": minor
---

<!-- release: behaviour -->

**The commit gate checks the symbols manifest layout.** `kibi check --staged` refuses a commit that stages `.kb/symbols.yaml` out of the canonical layout CI compares it with; run `kibi sync --refresh-symbol-coordinates`, review and stage it. <!-- test: packages/cli/tests/commands/check-staged-gate-cli.test.ts::refuses a staged manifest out of the canonical layout -->

### Technical summary

- `kibi upsert` writes a new or canonical manifest in the canonical layout. A manifest that had already drifted keeps its authored layout. <!-- test: packages/cli/tests/commands/symbols-manifest-writers.test.ts::kibi upsert leaves a manifest the generated check accepts -->
- `kibi merge-driver` writes a merged record in canonical form when the current manifest was canonical. <!-- test: packages/cli/tests/commands/symbols-manifest-writers.test.ts::kibi merge-driver writes a merged record in canonical form -->
