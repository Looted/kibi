---
"@getkibi/opencode": patch
---

<!-- release: fix -->

**The OpenCode `bash` tool is guarded against changing the Kibi level.** A `kibi init --level remember` run through OpenCode's `bash` tool, or a shell write to a requirement's `required_evidence`, went through without the stop-and-ask notice that every other edit path gets, because the guard only knew the `shell` and `Bash` tool names. The `bash` tool is now stopped once per session like the rest.
