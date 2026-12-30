---
"@getkibi/cli": patch
---
<!-- release: fix -->
**A requirement's body can be corrected to its recorded text.** `kibi check --staged` now accepts an edit that makes the statement in a requirement's body say exactly what its `semantic_text` already says. It used to ask for a new `semantic_text`. An edit that makes the two differ is still refused.<!-- test: packages/cli/tests/consumer/staged-statement-drift.test.ts::accepts a body corrected to the recorded text and refuses one that leaves it -->
