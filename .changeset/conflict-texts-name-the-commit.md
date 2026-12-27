---
"@getkibi/agent-core": patch
"@getkibi/cli": patch
"@getkibi/mcp": patch
"kibi-claude": patch
"@getkibi/codex": patch
"@getkibi/cursor": patch
"kibi-zcode": patch
"kibi-antigravity": patch
"kibi-vibe": patch
"@getkibi/opencode": patch
---
<!-- release: fix -->
**Kibi names the commit behind code that disagrees with a rule.** A firm requirement recorded after its code now says so in `kb_search` and `kb_query`, a related write warns about it, and conflict reports name the commit and its subject.

`kb_search` answers and `kb_query` by id carry a `codeNote` when the implementing code got its current behaviour before the requirement was recorded; it does not put the requirement in doubt. <!-- test: packages/cli/tests/consumer/code-predates-record.test.ts::kb_search and kb_query say the record was not checked against that code -->
A `kb_record` or requirement `kb_upsert` result warns about such a related requirement, saying a no-conflict outcome compares records, not code. <!-- test: packages/cli/tests/consumer/code-predates-record.test.ts::a later write on the same code warns that no-conflict compares records only -->
Contradiction reports and signoff questions name the commit behind the code. <!-- test: packages/cli/tests/consumer/code-predates-record.test.ts::a recorded contradiction names the commit wherever it is reported -->
Code committed together with its requirement is no longer described as older than the record. <!-- test: packages/agent-core/tests/code-drift.test.ts::code committed together with the record does not predate it -->
A commit that is not yet on the default branch of `origin` is not described as older than a record. <!-- test: packages/agent-core/tests/predating-record.test.ts::says nothing of a commit the default branch does not have -->
The default branch is the one `origin/HEAD` names; where the clone records none, or names one that is gone, no commit is left out for being unmerged. <!-- test: packages/cli/tests/consumer/code-predates-record.test.ts::kb_search reads the default branch only from a valid origin/HEAD -->
