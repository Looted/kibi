---
"@getkibi/cli": patch
---

<!-- release: behaviour -->

**Stricter credential screen and a quieter local semantics offer in bootstrap.** Documentation lines that write a passcode, pw, PIN, login or auth value no longer become facts. <!-- test: packages/cli/tests/operations-mutation/bootstrap/semantic-enrichment.test.ts::screens credential words only where a value is written after them --> `kb_plan_bootstrap` offers `@getkibi/plugin-local-semantic` and `@getkibi/plugin-onboarding` only when the repository has at least five Markdown documents besides README, changelog, license and community files. <!-- test: packages/cli/tests/operations-mutation/bootstrap/plugin-offers.test.ts::offers @getkibi/plugin-local-semantic from five prose Markdown documents on -->

`login`, `PIN`, `pw` and `auth` count only when a value follows them as a credential would be written, so prose such as "Pin the version" or "the login page redirects" is still read. <!-- test: packages/cli/tests/operations-mutation/bootstrap/semantic-enrichment.test.ts::screens credential words only where a value is written after them -->
