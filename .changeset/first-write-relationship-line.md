---
"@getkibi/cli": patch
"@getkibi/runtime": patch
"@getkibi/mcp": patch
---

<!-- release: new -->

**The first message gives `kb_upsert`'s relationship fields too.** The MCP server's instructions and the Kibi section `kibi init` writes into AGENTS.md now carry a third input line, `kb_upsert {type, id, properties, relationships: [{from, to, type: ...}]}` (the entity write that carries the links), so an agent that sees tools by name only knows which fields a relationship takes and which types exist before its first link. Run `kibi init` again to refresh the AGENTS.md section.

Technical summary: `operationInputShapeLines` renders the line from the `relationships` item of kb_upsert's `businessInputSchema` (a field the schema lacks throws, as for the other two lines); `serverInstructions` and `agentInstructionsFor` already print every line it returns.
