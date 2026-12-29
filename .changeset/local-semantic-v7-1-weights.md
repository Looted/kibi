---
"@getkibi/plugin-local-semantic": minor
---

<!-- release: behaviour -->

**Retrained local semantic model (`KLSM v7.1`).** `@getkibi/plugin-local-semantic` ships new weights, so its shadow answers differ from the previous ones; keep it in `shadow` mode. <!-- test: packages/plugin-local-semantic/tests/local-semantic.test.ts::matches Python KLSM v7.1 reference outputs to < 1e-5 across all 5 heads -->

Technical summary: the model was trained on Kibi's own knowledge base, several test projects and synthetic data, with Apache-2.0 teachers over an MIT static backbone.
