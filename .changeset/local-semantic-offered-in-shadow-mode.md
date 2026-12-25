---
"@getkibi/cli": patch
"@getkibi/mcp": patch
"@getkibi/runtime": patch
"@getkibi/plugin-local-semantic": patch
---

<!-- release: behaviour -->

**Bootstrap offers the local semantic plugin in shadow mode.** `kb_plan_bootstrap` offers `@getkibi/plugin-local-semantic` with its four capabilities in `shadow` mode, so the model's answers are not applied while it is awaiting retraining. <!-- test: packages/cli/tests/consumer/bootstrap-local-semantic-offer.test.ts::offers every local semantics capability in shadow mode --> If your `package.json` activates the plugin in `replace` or `augment` mode, change those modes to `shadow`.

`kb_semantic_advisor` and `kb_compile_intent` only report the classifier's and ontology pack's answers beside the built-in ones.

Technical summary: the plugin offer and the package's activation example use `shadow` for the semantic classifier, vocabulary alignment, property alignment and ontology pack. <!-- test: packages/plugin-local-semantic/tests/local-semantic.test.ts::activates every capability in shadow mode in the README example --> The modes go back to `augment` or `replace` once a retrained bundle passes the gates in `docs/ml-model-iteration.md`.
