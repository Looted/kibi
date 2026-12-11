---
"@getkibi/opencode": patch
---

<!-- release: fix -->

**On OpenCode v2, the notes Kibi adds after a tool call now reach the agent.** The read rows, held-rule notes and capture template that Kibi appends after a tool call were built but never copied into the result OpenCode v2 hands to the model, so the agent saw none of them. They are now added to the tool result, whether its content is a list of text parts, a string, or only structured output. Failed tool calls and calls with no note are left unchanged.
