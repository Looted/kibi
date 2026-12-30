---
"@getkibi/plugin-sdk": minor
"@getkibi/plugin-builtin": minor
"@getkibi/cli": minor
---

<!-- release: new, highlight -->

**Additive `kibi.property-alignment.v1` capability and optional offline `@getkibi/plugin-local-semantic` plugin.** Kibi adds a modeling-time `kibi.property-alignment.v1` capability (`rankProperties`) that aligns synonymous property keys on an already-resolved subject while checking candidate-set containment and physical-dimension compatibility (falling back to the builtin provider when a replace provider returns an incompatible candidate). External property-alignment providers are wired into `kb_model_requirement` via `EXTERNAL_PROPERTY_ALIGNMENT_OPERATIONS`.

The new optional `@getkibi/plugin-local-semantic` package bundles a zero-network, zero-secrets `KLSM v7.1` quantized `int8` runtime implementing `kibi.semantic-classifier.v1`, `kibi.vocabulary-alignment.v1`, `kibi.property-alignment.v1`, and `kibi.ontology-pack.v1` for Kibi's 78 predicate schemas. Its model is not yet accurate enough to act on: Kibi runs its capabilities in `shadow` mode whatever mode your `package.json` names, so its answers are compared, never applied. <!-- test: packages/cli/tests/consumer/bootstrap-local-semantic-offer.test.ts::runs a hand install in shadow mode even when package.json asks for replace or augment --> Bootstrap, `kibi status`, `kibi doctor` and session-start notes do not suggest it. <!-- test: packages/cli/tests/consumer/bootstrap-local-semantic-offer.test.ts::never offers local semantics, whatever documents the repository holds -->
