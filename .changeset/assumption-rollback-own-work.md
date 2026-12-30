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
"@getkibi/openclaw": patch
"@getkibi/pi": patch
"@getkibi/dsh": patch
---
<!-- release: behaviour -->
**Rolling back an assumption no longer points at the commit it questions.** Kibi works out how to undo the agent's work itself: its own commits, or the uncommitted change before there are any.

`kb_review_firm_edit` refuses a `rollback` that names the commit behind the code, an older one, or anything that is not a commit id. <!-- test: packages/cli/tests/consumer/assumption-rollback-flow.test.ts::the commit behind the code, older commits and prose are refused -->
The warning of an uncommitted change gives the `git restore` command for its file. <!-- test: packages/cli/tests/consumer/assumption-rollback-flow.test.ts::before the edit there is nothing to undo, then only the work tree -->
Once the work is committed it names that commit to revert. <!-- test: packages/cli/tests/consumer/assumption-rollback-flow.test.ts::once committed, the work's own commit is reverted, never the fix -->
`kibi signoff --assume` checks its entries the same way.
