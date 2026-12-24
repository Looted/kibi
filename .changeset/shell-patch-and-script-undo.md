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

<!-- release: behaviour -->

**The hooks recognise a patch and a `git rm` made through the shell, and a script that undoes its own edit.** A shell call of `apply_patch` or `git rm` is treated like an edit made with an edit tool: it gets the requirement notes, and Codex holds the first one of firm code once, as it does for other edits. `bash -c '<edit>; git checkout -- <file>'` is no longer treated as an edit.

- The files of the patch are read from its here-document, the pipe that feeds it or its argument. <!-- test: packages/claude/tests/hook-runner-decisions.test.ts::a patch applied through the shell gets the notes of an edit -->
- Codex holds the first shell patch or `git rm` of code that implements a firm requirement, and lets the same call through when it is made again. <!-- test: packages/codex/tests/hook-runner-decisions.test.ts::git rm of firm code holds the call once -->
- A restore inside the `-c` script counts under the same rules as one in the command line itself. <!-- test: packages/claude/tests/hook-runner-decisions.test.ts::a shell script that puts its own edit back gets no edit notes -->
