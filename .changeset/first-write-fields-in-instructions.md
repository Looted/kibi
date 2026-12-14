---
"@getkibi/cli": patch
"@getkibi/runtime": patch
"@getkibi/mcp": patch
---

<!-- release: new -->

**The first write's fields are in the first message.** The MCP server's instructions and the Kibi section `kibi init` writes into AGENTS.md now give the input of `kb_record` and of a new requirement's `kb_upsert` in one line each, so an agent that sees tools by name only no longer has to load a skill (or fail a call) to learn the shape. Run `kibi init` again to refresh the AGENTS.md section.

Technical summary: `operationInputShapeLines` (`cli/src/public/operations/input-shapes.ts`, exported through `@getkibi/runtime`) renders both lines from the operation specs' `businessInputSchema`, so a field added to or removed from the schema changes the line (a pick that names a field the schema lacks throws). `serverInstructions` appends the lines after the tool overview, and `agentInstructionsFor` writes them as `- Input:` bullets after the rules. The session brief is unchanged: at 899 characters it is at its 900-character cap.
