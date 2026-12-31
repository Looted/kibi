---
"@getkibi/cli": minor
"@getkibi/runtime": patch
"@getkibi/mcp": patch
"kibi-claude": patch
"@getkibi/codex": patch
"@getkibi/cursor": patch
"kibi-zcode": patch
"kibi-antigravity": patch
"kibi-vibe": patch
"@getkibi/opencode": patch
"@getkibi/pi": patch
"@getkibi/openclaw": patch
"@getkibi/dsh": patch
---

<!-- release: fix -->

**The titles Kibi writes are whole phrases instead of text cut with an ellipsis.** `kb_record` and `kibi supersede` take the first sentence as the title, or a whole phrase of it when it is longer than 100 characters. <!-- test: packages/cli/tests/consumer/derived-titles.test.ts::a long statement is titled with a whole phrase by record and supersede --> `kibi supersede` also accepts a `title`. <!-- test: packages/cli/tests/operations/supersede-in-process.test.ts::titles a long replacement with a whole phrase, or with the title sent --> `kb_model` names a new strict requirement from the words of its statement instead of `REQ-AUTO-<hash>`, and titles its facts with the claim instead of `<key> = <value>`. <!-- test: packages/cli/tests/consumer/derived-titles.test.ts::kb_model names a requirement from the statement when no id is passed --> Existing ids are not changed.
