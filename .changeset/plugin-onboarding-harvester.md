---
"@getkibi/plugin-sdk": minor
"@getkibi/plugin-builtin": minor
"@getkibi/plugin-onboarding": minor
"@getkibi/cli": minor
---

<!-- release: new, highlight -->

**Additive `kibi.onboarding-harvester.v1` capability and optional `@getkibi/plugin-onboarding` plugin.** Kibi adds an offline `kibi.onboarding-harvester.v1` capability (`harvest`) offered in `kb_plan_bootstrap` `pluginOffers` alongside `@getkibi/plugin-local-semantic`, together with the zero-network, zero-secrets `@getkibi/plugin-onboarding` package (`KLOM v1` quantized `int8` runtime). <!-- test: packages/cli/tests/operations/bootstrap-offline-plugins-cli.test.ts::offers offline plugins, enriches plans with KLSM v3 and KLOM v1, and excludes networked providers -->

During `kb_plan_bootstrap`, active offline onboarding harvesters classify non-modal Markdown spans (`normative_intent`, `rationale`, `observation`, `open_question`, `ignore`), surface unmatched non-credential policy constants as cited `bootstrap:code-invariant` observation facts for human confirmation without copying source literals, and attach cross-modal `suggested_implements` and `suggested_test` traceability hints onto planned requirement candidates. <!-- test: packages/cli/tests/operations/bootstrap-offline-plugins-cli.test.ts::offers offline plugins, enriches plans with KLSM v3 and KLOM v1, and excludes networked providers -->
