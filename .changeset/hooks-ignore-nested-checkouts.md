---
"@getkibi/agent-core": patch
"kibi-antigravity": patch
"kibi-claude": patch
"@getkibi/codex": patch
"@getkibi/cursor": patch
"@getkibi/opencode": patch
"kibi-vibe": patch
"kibi-zcode": patch
---

<!-- release: fix -->

**Hooks ignore edits in nested checkouts.** An edit in a Git worktree, sub-repository or nested Kibi workspace inside your project, such as `.worktrees/<branch>/`, is no longer treated as an edit of the outer project; open the session in that folder to get its guidance.

- The shared path check behind the Antigravity, Claude Code, Codex, OpenCode and ZCode hooks no longer returns a workspace path for a file below a nested `.git` or `.kb/manifest.json`. <!-- test: packages/agent-core/tests/nested-checkout-paths.test.ts::hook paths below a nested ${marker} boundary are not workspace paths -->
- A nested `.kb/manifest.json` also counts for a package with its own knowledge base and for a Git submodule that has one: a session opened in the outer project gets no guidance for those files from either knowledge base.
- The check also resolves symlinks, so a file reached through a link that leads out of the project is no longer a project file. <!-- test: packages/agent-core/tests/nested-checkout-paths.test.ts::a path that a symlink leads out of the workspace is not a workspace path -->
- Cursor hooks give no note and no Stop follow-up for an edit in a nested checkout. <!-- test: packages/cursor/tests/hook-runner-nested-checkout.test.ts::an edit in a nested checkout gets no note and no stop follow-up -->
- Mistral Vibe hooks do not count an edit in a nested checkout as the session's first source edit. <!-- test: packages/vibe/tests/guard.test.mjs::an edit in a nested checkout is not an edit of this workspace -->
- A shell command that changes files of a nested checkout no longer counts them for the Antigravity and Claude Code hooks, which read the changed files from Git. <!-- test: documentation/tests/e2e/packed/hooks-nested-checkout.test.ts::${host.name} (${how}): a nested checkout's source is not -->
- Mistral Vibe no longer looks up a nested checkout's file in the outer knowledge base after an edit. <!-- test: documentation/tests/e2e/packed/hooks-nested-checkout.test.ts::Mistral Vibe: a nested checkout's source is neither counted nor looked up -->
