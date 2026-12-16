---
"@getkibi/cli": patch
"@getkibi/mcp": patch
"@getkibi/runtime": patch
---

<!-- release: new -->

**Replace a requirement from the MCP server.** `kb_supersede` is now an MCP tool, so an agent on any host can plan and apply a supersede without a shell. The default tool list grows from 19 to 20 tools.

Technical summary: `kb_supersede` joins `MCP_TOOL_ORDER` and the tool registry and runs the same operation as `kibi supersede`; the `core` profile is unchanged and the tool is offered through the CLI route at level `remember`. The operation description and two field descriptions are shorter, the full-list size ceilings in the tool-surface test rise from 126,000 to 133,000 characters and from 62,000 to 67,000 model-facing characters, and the docs, skills, contract fixtures and tool-count proof now say 20.
