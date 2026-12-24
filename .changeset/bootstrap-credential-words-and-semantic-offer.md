---
"@getkibi/cli": patch
---

<!-- release: behaviour -->

**Stricter credential screen and a quieter local semantics offer in bootstrap.** `kb_plan_bootstrap` plans no fact from a documentation heading or line that writes out a credential. <!-- test: packages/cli/tests/consumer/bootstrap-credential-lines.test.ts::plans no fact from a line that writes out a credential --> It offers `@getkibi/plugin-local-semantic` and `@getkibi/plugin-onboarding` only when the repository has at least five Markdown documents besides README, changelog, license, community and agent instruction files. <!-- test: packages/cli/tests/consumer/bootstrap-local-semantic-offer.test.ts::offers no local semantics for four documents besides the boilerplate -->

The screen now reads passcode, `pw`, `PIN`, `login`, `auth` and `Bearer` values, reads requirement wording such as `must be` or `must use` as an assignment, leaves algorithm, encoding and hash names (and keys such as a cache or partition key) alone, and also covers requirement candidates from `must`, `shall` and `should` lines. A withheld requirement line or heading is listed in `suppressedCandidates` with its file and line and the reason `credential_like`, without its text. <!-- test: packages/cli/tests/consumer/bootstrap-credential-lines.test.ts::withholds a credential written as a requirement -->
