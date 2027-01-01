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
A commit that came in from elsewhere is never named; where Kibi cannot tell which commits are the work, it says so. <!-- test: packages/agent-core/tests/assumption-rollback.test.ts::are never a teammate's commit that was fast-forwarded in -->
Code recorded as contradicting a rule before any commit holds it can be assumed about straight away; the record then names no commit behind the code. <!-- test: packages/cli/tests/operations/assumption-inprocess.test.ts::passes the commit gate on an assumption, which then reverts the work -->
A commit of which any part is another branch's, such as a cherry-pick or a squash merge with your own edit on top, is not named as the work; Kibi says it cannot tell. <!-- test: packages/agent-core/tests/assumption-rollback.test.ts::is not named after an edited cherry-pick of a fix --> <!-- test: packages/agent-core/tests/assumption-rollback.test.ts::is not named after a squash of a fetched local branch -->
A change another branch already holds, cherry-picked or squash merged here, is not named as the work. <!-- test: packages/agent-core/tests/assumption-rollback.test.ts::is not this work's when it was cherry-picked --> <!-- test: packages/agent-core/tests/assumption-rollback.test.ts::is not this work's when it was squash merged -->
A file renamed but not staged is undone under both names. <!-- test: packages/agent-core/tests/assumption-rollback.test.ts::is told below the repository's root -->
For contradicted code no commit holds, Kibi keeps a copy of the file as it was when the assumption was recorded and undoes to that copy, not to HEAD. <!-- test: packages/agent-core/tests/assumption-rollback.test.ts::keeps what the file held when it was recorded --> <!-- test: packages/cli/tests/operations/assumption-inprocess.test.ts::passes the commit gate on an assumption, which then reverts the work -->
Recording an assumption again is refused once nothing sets the rule against the code. <!-- test: packages/cli/tests/consumer/assumption-rollback-flow.test.ts::is not assumed about again once nothing contradicts it -->
An id in a committed assumption record is never passed to Git as an option. <!-- test: packages/agent-core/tests/assumption-rollback.test.ts::is never read by Git as an option, so nothing is written -->
Commits made after that copy are undone by putting the copy back, never by reverting them over what the file held before. <!-- test: packages/cli/tests/operations/assumption-inprocess.test.ts::passes the commit gate on an assumption, which then reverts the work -->
Putting that copy back does not close the assumption: only the person's answer, or a full reversal by revert, does. <!-- test: packages/cli/tests/operations/assumption-inprocess.test.ts::stays open and refuses the pull request when Kibi's copy is put back -->
A revert that leaves any of the copy's changes in the file, or where that cannot be told, leaves the assumption open. <!-- test: packages/cli/tests/operations/assumption-inprocess.test.ts::stays open when only the later part was committed and is reverted --> <!-- test: packages/cli/tests/operations/assumption-inprocess.test.ts::stays open when a line of the copy is found elsewhere -->
