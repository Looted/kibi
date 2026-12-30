---
"@getkibi/cli": minor
"@getkibi/mcp": patch
"@getkibi/runtime": patch
"@getkibi/plugin-local-semantic": patch
---

<!-- release: new -->

**Opt-in log of shadow answers.** With `KIBI_SHADOW_LOG=1`, each shadow-mode answer for semantic classification, vocabulary and property alignment and ontology matching is written next to the built-in answer to `.kb/briefs/shadow/answers.jsonl` in your project, for evaluating a model. <!-- test: packages/cli/tests/consumer/shadow-log.test.ts::writes each shadow answer beside the built-in one when the user turns it on --> It is off by default, and nothing is written without it. <!-- test: packages/cli/tests/consumer/shadow-log.test.ts::writes nothing by default --> A project `.env.kibi` cannot turn it on. <!-- test: packages/cli/tests/consumer/shadow-log.test.ts::stays off when only the project's .env.kibi asks for it --> The file holds your requirement text and is never sent anywhere.
