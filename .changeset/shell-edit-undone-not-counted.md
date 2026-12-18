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

**A shell command that puts a file back, or edits another checkout, no longer counts as a firm edit.** The hooks counted every file a shell command wrote as edited, so a probe that added a line to a file and restored it later in the same command (from a copy it made first, by moving the copy back, or with `git checkout -- <file>` or `git restore <file>`) was put to the person as an edit of a firm requirement's code. A file the command restores in a step that runs whatever the steps before it return (after `;` or a new line, outside an `if` or loop body) is no longer counted as edited. A restore that may be skipped (`edit && test && cp backup file`), a file written again after its restore, and a `git restore` with no earlier edit in the command still count.

A relative path a shell command writes now resolves in the directory the shell is in at that point: after `cd` (or `pushd`) to a plain path, outside a subshell that has ended and outside a here-document body. Before, it resolved against the session's directory and every directory the command named in a `cd`, so an edit in another checkout or a scratch repository matched the workspace's file of the same name. A `cd` whose target is not a plain path (`cd -`, `cd $DIR`, `popd`) keeps the old behaviour for the commands after it.
