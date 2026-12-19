---
"kibi-claude": patch
---

<!-- release: behaviour -->

**A firm requirement is confirmed only by a prompt that named it.** When one shell command edits several firm files, Claude Code asks about the first and, after its keeps receipt, about the next. Allowing the later prompt no longer counts as your answer to an earlier prompt for the same command that named a different requirement, so that requirement is asked about again before its next edit.
