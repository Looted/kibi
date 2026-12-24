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

**The hooks recognise a patch applied through the shell and a script that undoes its own edit.** A shell call of `apply_patch` gets the same requirement notes as an edit made with an edit tool, and `bash -c '<edit>; git checkout -- <file>'` is no longer treated as an edit.

- The files of the patch are read from its here-document, the pipe that feeds it or its argument. <!-- test: packages/claude/tests/hook-runner-decisions.test.ts::a patch applied through the shell gets the notes of an edit -->
- A restore inside the `-c` script counts under the same rules as one in the command line itself. <!-- test: packages/claude/tests/hook-runner-decisions.test.ts::a shell script that puts its own edit back gets no edit notes -->
