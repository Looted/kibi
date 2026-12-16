---
"@getkibi/opencode": patch
---

<!-- release: fix -->

**On OpenCode v2, the notes Kibi adds after a tool call now reach the agent.** The read rows that Kibi appends after a tool call were built but never copied into the result OpenCode v2 hands to the model, so the agent saw none of them. They are now added to the tool result, whether its content is a list of text parts, a string, or only structured output. Failed tool calls and calls with no note are left unchanged.

OpenCode v2 offers no prompt or idle hook to plugins (its plugin context has no `chat.message` or `session.idle` equivalent), so the rule-capture notes that depend on them (the held-rule note after a source edit, the `kb_record` capture template, and the idle reminders to record or sign off) work on OpenCode v1 only. On v2 the session guidance and the bundled skills still tell the agent to record a stated rule with `kb_record`, and `kibi check --staged` still gates the commit.
