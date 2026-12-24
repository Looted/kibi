---
"@getkibi/cli": patch
---

<!-- release: behaviour -->

**Stricter credential screen and a quieter local semantics offer in bootstrap.** `kb_plan_bootstrap` plans no fact from a documentation heading or line that writes out a credential. <!-- test: packages/cli/tests/consumer/bootstrap-credential-lines.test.ts::plans no fact from a line that writes out a credential --> It offers `@getkibi/plugin-local-semantic` and `@getkibi/plugin-onboarding` only when the repository has at least five Markdown documents besides README, changelog, license, community and agent instruction files. <!-- test: packages/cli/tests/consumer/bootstrap-local-semantic-offer.test.ts::offers no local semantics for four documents besides the boilerplate -->

The screen leans towards withholding, because a secret copied into a shared knowledge base costs more than a candidate authored by hand. A line that pairs a credential word (password, passphrase, passcode, PIN, secret, credentials, API, access or private key, login) with a written value is withheld and listed in `suppressedCandidates` with its file and line and the reason `credential_like`, without its text. <!-- test: packages/cli/tests/consumer/bootstrap-credential-lines.test.ts::withholds a value however the rule words it --> It is kept when the words after the credential read as a description it knows, such as a property, a size or an algorithm name. <!-- test: packages/cli/tests/consumer/bootstrap-credential-lines.test.ts::keeps rules that only describe a credential --> When unsure the screen withholds, so it can hold back a harmless line, and no list of wordings catches every secret. It covers requirement candidates from `must`, `shall` and `should` lines too.
