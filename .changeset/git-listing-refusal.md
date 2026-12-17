---
"@getkibi/cli": patch
---

<!-- release: fix -->

**A repository Git refuses to list is a coded refusal.** When Git is installed and the workspace has a repository, but listing its files fails (a repository owned by another user, an unreadable index), `kibi check`, `kibi sync` and the other commands that snapshot the workspace now stop with `GIT_REPOSITORY_UNREADABLE` (or `GIT_NOT_AVAILABLE`), Git's own reason and the `git status` / `safe.directory` step that fixes it. Before, the bare child-process error reached the top level with no Kibi stack frame, so the failure could not be told from a crash.
