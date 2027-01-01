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
<!-- release: fix -->
**The question about contradicted code reaches you.** When an agent records that code contradicts a firm requirement, its question is kept, `kibi signoff` lists the contradiction, and the end of the turn says it before other reminders.

`kb_review_firm_edit` stores `conflictQuestion` on a `contradicted` review, and the reports that show the contradiction carry it. <!-- test: packages/cli/tests/operations/open-contradiction-surfaces.test.ts::stores the question and the commit behind the code -->
The record also keeps the commit behind the contradicted code: a later one already on origin's default branch, else the last one before the requirement was recorded, so the agent's own commit is not named for it. <!-- test: packages/cli/tests/operations/open-contradiction-surfaces.test.ts::is the one before the rule, though the agent committed its edit first -->
Someone else's later commit on the default branch is the one named. <!-- test: packages/cli/tests/operations/open-contradiction-surfaces.test.ts::is someone else's later commit on the default branch -->
This branch's own commit is not. <!-- test: packages/cli/tests/operations/open-contradiction-surfaces.test.ts::is not this branch's own commit, with a default branch recorded -->
Code renamed since the rule is followed to its old name. <!-- test: packages/cli/tests/operations/open-contradiction-surfaces.test.ts::goes on to an assumption after the file was renamed -->
Code written since the rule is named by its last commit, so the contradiction can still be answered by an assumption. <!-- test: packages/cli/tests/operations/open-contradiction-surfaces.test.ts::goes on to an assumption for code written after the rule -->
A record without that commit is read the same way. <!-- test: packages/cli/tests/operations/open-contradiction-surfaces.test.ts::is found for a record that names none -->
A stored commit that is not an object id is ignored, so a committed record cannot pass an option to Git. <!-- test: packages/cli/tests/operations/open-contradiction-surfaces.test.ts::is not run by signoff, a stop or the staged check -->
Whenever a stop says anything while a choice is open, it leads with the open choices; a stop with nothing else says them again only when they or their questions change. <!-- test: packages/cli/tests/operations/open-contradiction-surfaces.test.ts::Claude Code, Codex and ZCode say the question first -->
DeepSeek Harness reminds once before a turn ends, so there a changed choice is said with the next prompt. <!-- test: packages/cli/tests/operations/open-contradiction-surfaces.test.ts::DeepSeek Harness says the question first -->
`kibi signoff` lists open contradictions right after open assumptions. <!-- test: packages/cli/tests/operations/open-contradiction-surfaces.test.ts::signoff lists it before the requirements, not as nothing to see -->
In the Claude Code, Codex, Cursor, ZCode, Antigravity, OpenCode, Pi, DeepSeek Harness, OpenClaw and Agent Plugin hooks, the open choice comes before the reminder about recording or checking. <!-- test: packages/cli/tests/operations/open-contradiction-surfaces.test.ts::Claude Code, Codex and ZCode say the question first --> <!-- test: packages/cli/tests/operations/open-contradiction-surfaces.test.ts::Cursor says the question first --> <!-- test: packages/cli/tests/operations/open-contradiction-surfaces.test.ts::Antigravity says the question first --> <!-- test: packages/cli/tests/operations/open-contradiction-surfaces.test.ts::the portable Agent Plugin says the question first --> <!-- test: packages/cli/tests/operations/open-contradiction-surfaces.test.ts::OpenCode says the question first --> <!-- test: packages/cli/tests/operations/open-contradiction-surfaces.test.ts::Pi says the question first --> <!-- test: packages/cli/tests/operations/open-contradiction-surfaces.test.ts::DeepSeek Harness says the question first --> <!-- test: packages/cli/tests/operations/open-contradiction-surfaces.test.ts::OpenClaw puts the question before the turn ends and keeps it owed -->
Kibi for Vibe has no stop hook.
