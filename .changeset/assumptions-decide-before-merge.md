---
"@getkibi/agent-core": minor
"@getkibi/cli": minor
"@getkibi/mcp": minor
"@getkibi/core": minor
"kibi-claude": minor
"@getkibi/codex": minor
"@getkibi/cursor": minor
"kibi-zcode": minor
"kibi-antigravity": minor
"kibi-vibe": minor
"@getkibi/opencode": minor
"@getkibi/pi": patch
"@getkibi/dsh": patch
---
<!-- release: new -->
**An agent no longer has to stop on a contested rule: it records an assumption and you decide before the pull request.** When the code of a firm requirement disagrees with it, the agent goes ahead on the side it recommends and Kibi holds the pull request and the default branch until you answer.

`kb_review_firm_edit` takes a new verdict, `assumption`, with the side taken, your question, the recommendation and the commits to roll back. The commit gate lets such a change commit with a warning. <!-- test: packages/cli/tests/consumer/assumption-flow.test.ts::the commit gate warns and lets the change commit -->
`kibi check` blocks on an open assumption through the new `open-assumption` rule. <!-- test: packages/cli/tests/consumer/assumption-flow.test.ts::the whole-KB check blocks and lists the question -->
The hooks of Claude Code, Codex, Cursor, OpenCode, Mistral Vibe, ZCode and Antigravity refuse to open a pull request or mark one ready while one is open. <!-- test: packages/cli/tests/consumer/assumption-flow.test.ts::no pull request is opened or marked ready -->
New `pre-merge-commit` and `pre-push` Git hooks refuse a merge commit on, or a push to, the default branch. <!-- test: packages/cli/tests/consumer/assumption-flow.test.ts::only the default branch refuses a merge commit or a push -->
While one is open, a stop reminder asks you about it instead of asking for a signoff view. <!-- test: packages/cursor/tests/agent-plugin-hook-runner.test.ts::asks about an open assumption instead of a signoff view -->
`kibi signoff` lists open assumptions first. <!-- test: packages/cli/tests/consumer/assumption-flow.test.ts::signoff lists it first, with a way to answer -->
A `keeps` verdict is refused for an edit of code older than its rule that touches what the rule names. <!-- test: packages/cli/tests/consumer/assumption-flow.test.ts::keeps is refused and points to the assumption --> In Mistral Vibe, an assumption recorded after the hook held an edit of firm code lets the retry through, as a `keeps` receipt does. <!-- test: packages/vibe/tests/guard.test.ts::firmEditBeforeReason lets the retry through once an assumption is recorded after the hold -->
Run `kibi hooks install` to add the two Git hooks to an existing checkout.
