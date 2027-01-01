---
"@getkibi/agent-core": minor
"@getkibi/cli": minor
"@getkibi/mcp": minor
"@getkibi/runtime": minor
"@getkibi/opencode": patch
"@getkibi/codex": patch
"@getkibi/cursor": patch
"@getkibi/pi": patch
"@getkibi/dsh": patch
"@getkibi/openclaw": patch
"kibi-claude": patch
"kibi-zcode": patch
"kibi-antigravity": patch
"kibi-vibe": patch
---

<!-- release: new -->

**Kibi keeps working in a repository when Git cannot be found.** It reads the branch and the tracked files from the repository itself, keeps recording to that branch, and tells the agent how to get Git back. <!-- test: packages/cli/tests/consumer/git-missing.test.ts::sync and record keep to the branch's store and name what is not checked -->

Technical summary: `kb_status` and `kb_check` list every check that was not run under `notChecked`, with a `git_not_found` warning, and features that read Git refuse with `GIT_NOT_AVAILABLE`. <!-- test: packages/cli/tests/consumer/git-missing.test.ts::features that need Git refuse with GIT_NOT_AVAILABLE --> Kibi still refuses everything when the branch or the tracked files cannot be known for certain: a detached HEAD, a rebase, a bare or reftable repository, `GIT_DIR` or `GIT_WORK_TREE`, unreadable `.git` files, or a split or sparse index. <!-- test: packages/cli/tests/consumer/git-missing.test.ts::refuses when the branch cannot be known, and writes no store -->

Hooks and the OpenCode plugin look for Git only inside a Kibi project, and leave `PATH` alone elsewhere. <!-- test: packages/claude/tests/git-lookup-entry.test.ts::outside a Kibi project a hook run leaves PATH alone -->
