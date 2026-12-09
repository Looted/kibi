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

**The firm-edit note states a file's history when its requirement is not in doubt.** When the code last changed before a firm requirement was recorded and nothing has touched it since, the note says so.

After the requirement's statement, the pre-edit note for a firm requirement not in doubt now adds a line: the file's last commit (short id, subject and date) and the date the requirement was recorded, with the fact that the code has not drifted from the record. The line is left out when the file has no history, Git is unavailable, or a later commit changed the file. The general paragraph now says that calling a mismatch "drift" is the person's decision, and that a `keeps` verdict is wrong whenever the code before the edit did not already do what the statement says, even if the edit makes it agree.
