---
"@getkibi/cli": patch
"@getkibi/mcp": patch
---

<!-- release: fix -->

**Next actions name files relative to the workspace.** A call that gave a file as an absolute path inside the workspace could get it back that way in a retry or follow-up call, which another checkout of the repository then refused. <!-- test: packages/cli/tests/consumer/offered-input-paths.test.ts::the kb_supersede plan's next action names a planned document plainly -->

### Technical summary

- The inputs of `nextActions` from the CLI JSON route and the MCP server, among them the `kb_supersede` plan and the retries and follow-ups of `kb_record` and `kb_upsert`, write such a path relative to the workspace root. <!-- test: packages/cli/tests/consumer/offered-input-paths.test.ts::the retries and follow-ups of kb_record and kb_upsert name the file plainly -->
- A `plan` offered for approval keeps its own bytes, and on Linux and macOS a path with a backslash in it is offered as written.
- A path outside the workspace is offered as it was sent and is still refused. <!-- test: packages/cli/tests/consumer/offered-input-paths.test.ts::a path outside the workspace stays as sent and stays refused -->
