---
"@getkibi/openclaw": patch
---

<!-- release: new, highlight -->

**Kibi plugin for OpenClaw.** Install `@getkibi/openclaw` and register one Kibi MCP server for the Gateway to get the requirements linked to the files your OpenClaw agent edits, in whichever project it is working in, with warnings during work and one reminder about unchecked edits.

Technical summary: a native OpenClaw plugin (`kibi-openclaw`) built on `@getkibi/agent-core`. It finds the Kibi project of a tool call from the files it names, fills `workspaceRoot` on Kibi MCP calls, and bundles the Kibi skills.
