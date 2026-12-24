---
"@getkibi/cli": patch
---

<!-- release: behaviour -->

**Stricter credential screen and a quieter local semantics offer in bootstrap.** `kb_plan_bootstrap` plans no fact from a documentation heading or line that writes out a credential. <!-- test: packages/cli/tests/consumer/bootstrap-credential-lines.test.ts::plans no fact from a line that writes out a credential --> It offers `@getkibi/plugin-local-semantic` and `@getkibi/plugin-onboarding` only when the repository has at least five Markdown documents besides README, changelog, license, community and agent instruction files. <!-- test: packages/cli/tests/consumer/bootstrap-local-semantic-offer.test.ts::offers no local semantics for four documents besides the boilerplate -->

Any documentation heading or `must`, `shall` or `should` line that names a credential (password, passphrase, PIN, secret, credential, token, a key named for access such as an API, access, private, signing, encryption, SSH or HMAC key, a keypair or keystore, a bare "key" given a written value, auth or bearer) is withheld, whatever it says about it, and is listed in `suppressedCandidates` with its file and line and the reason `credential_like` for you to author by hand. <!-- test: packages/cli/tests/consumer/bootstrap-credential-lines.test.ts::withholds any rule or heading that names a credential --> A withheld heading is not quoted as context by the rules under it. <!-- test: packages/cli/tests/consumer/bootstrap-credential-lines.test.ts::never carries a withheld heading into the rules under it --> Lines that sign in with what reads as a value, issued token and key formats, URLs that carry a password and long random strings are withheld too. A secret written on a line that shows none of these signs is not detected.
