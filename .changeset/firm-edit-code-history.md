---
"@getkibi/agent-core": patch
"kibi-claude": patch
"@getkibi/codex": patch
"@getkibi/cursor": patch
"kibi-zcode": patch
"kibi-antigravity": patch
"kibi-vibe": patch
---

<!-- release: behaviour -->

**The firm-edit note states the history of the edited lines when its requirement is not in doubt, and asks the agent to check with the person first.** When the edited code last changed before a firm requirement was recorded and nothing has touched the file since, the note says so.

After the requirement's statement, the pre-edit note for a firm requirement not in doubt now adds a line: the last commit that touched the edited symbol's lines (short id, subject and date; the file's last commit when the lines are unknown) and the date the requirement was recorded, with the fact that the code has not drifted from the record. The line says the current behaviour predates the record and was made by that commit, and that before any edit that changes it the agent must ask the person, naming the commit and what it does; the request that prompted the edit does not settle it. The line is left out when the file has no history, Git is unavailable, or a later commit changed the file. The general paragraph now says that calling a mismatch "drift" is the person's decision, and that a `keeps` verdict is wrong whenever the code before the edit did not already do what the statement says, even if the edit makes it agree.
