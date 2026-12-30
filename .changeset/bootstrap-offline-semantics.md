---
"@getkibi/cli": minor
"@getkibi/plugin-local-semantic": minor
---

<!-- release: new, highlight -->

**Offline semantic enrichment in `kb_plan_bootstrap`.** `kb_plan_bootstrap` now uses configured offline (`permissions.network: false`) semantic, vocabulary-alignment, property-alignment, and ontology-pack providers to detect paraphrased requirement restatements, converge intra-batch subjects and properties, and annotate `sourceOnlySignals` with semantic lanes and 78-schema predicate hints. <!-- test: packages/cli/tests/operations/bootstrap-offline-plugins-cli.test.ts::offers offline plugins, enriches plans with KLSM v7.1 and KLOM v1, and excludes networked providers -->

External providers that declare `permissions.network: true` are excluded during `kb_plan_bootstrap` via `filterResolutionForOperation` so bootstrap plans stay offline, read-only, and hash-deterministic. <!-- test: packages/cli/tests/operations/bootstrap-offline-plugins-cli.test.ts::offers offline plugins, enriches plans with KLSM v7.1 and KLOM v1, and excludes networked providers -->
