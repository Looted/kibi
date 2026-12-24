---
"@getkibi/cli": patch
"@getkibi/runtime": patch
"kibi-claude": patch
"@getkibi/codex": patch
"@getkibi/cursor": patch
"kibi-zcode": patch
"kibi-antigravity": patch
"kibi-vibe": patch
"@getkibi/opencode": patch
---

<!-- release: behaviour -->

**Bootstrap copies no line that names a credential.** `kb_plan_bootstrap` never copies a documentation heading or line that names a credential or holds a recognizable credential value; it names the line by location only. <!-- test: packages/cli/tests/consumer/bootstrap-credential-lines.test.ts::plans no fact from a line that writes out a credential --> <!-- test: packages/cli/tests/consumer/bootstrap-credential-lines.test.ts::withholds any rule or heading that names a credential --> A withheld heading is not quoted as context by the rules under it. <!-- test: packages/cli/tests/consumer/bootstrap-credential-lines.test.ts::never carries a withheld heading into the rules under it --> Each withheld line is listed in `suppressedCandidates` with the reason `credential_like`, and handed on as an authoring follow-up (`Requirement needs authoring at path#Lline: withheld (credential_like)`), so your agent reads the line and records the rule without the value. <!-- test: packages/cli/tests/consumer/bootstrap-credential-lines.test.ts::hands each withheld line to the agent by location, with no text -->

Recognizable means a tested set: credential names, also written apart, in other languages or as `apiKey`-like keys; issued token and key formats, URLs that carry a password and long random strings; `*_PASS` identifiers and Wi-Fi keys; a password written beside an account name; and the rows of a table that pairs users with passwords. <!-- test: packages/cli/tests/consumer/bootstrap-credential-lines.test.ts::withholds other spellings, other languages and written pairs --> <!-- test: packages/cli/tests/consumer/bootstrap-credential-lines.test.ts::withholds further credential words and pairs after signing in --> <!-- test: packages/cli/tests/consumer/bootstrap-credential-lines.test.ts::withholds each further name of a credential --> <!-- test: packages/cli/tests/consumer/bootstrap-credential-lines.test.ts::withholds issued keys, URL passwords and long random strings --> <!-- test: packages/cli/tests/consumer/bootstrap-credential-lines.test.ts::withholds URL passwords, PASS names and Wi-Fi keys --> A line that only mentions a login, an owner, a port, a version, an image tag or a resource name is still planned. <!-- test: packages/cli/tests/consumer/bootstrap-credential-lines.test.ts::plans rules that only mention logins, owners and settings --> <!-- test: packages/cli/tests/consumer/bootstrap-credential-lines.test.ts::plans rules that use a credential's other meanings --> <!-- test: packages/cli/tests/consumer/bootstrap-credential-lines.test.ts::plans rules that write ports, versions, tags and paths --> A line with a password-shaped word is also withheld when it stands in the first block of text under a heading that names a credential (also a Setext heading), or right after such a heading, label or unfinished sentence; versioned names such as `postgres15`, `ES2022` or `m5.large` are not taken for passwords. <!-- test: packages/cli/tests/consumer/bootstrap-credential-lines.test.ts::withholds a value written after or under the line that names it --> <!-- test: packages/cli/tests/consumer/bootstrap-credential-lines.test.ts::withholds a value under a Setext heading or past a comment --> Some ordinary lines are withheld too and cost your agent one reading step.

**Limit:** a secret written in ordinary words, or with a name or shape Kibi does not know, is not detected.

**A quieter local semantics offer.** Bootstrap offers `@getkibi/plugin-local-semantic` and `@getkibi/plugin-onboarding` only when the repository has at least five Markdown documents besides README, changelog, license, community and agent instruction files. <!-- test: packages/cli/tests/consumer/bootstrap-local-semantic-offer.test.ts::offers no local semantics for four documents besides the boilerplate -->
