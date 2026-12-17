---
"@getkibi/mcp": patch
---

<!-- release: fix -->

**A workspace-less Kibi MCP server no longer runs another directory's code.** A server started with no workspace (`KIBI_MCP_NO_WORKSPACE=1`, such as the Antigravity launcher outside a project) now keeps the routing boundary of an attached server: a `workspaceRoot` the client did not open (no MCP root holds it and it is not listed in `KIBI_MCP_ROUTABLE_ROOTS`) is read by the server's own `kibi-mcp`, never by a `kibi-mcp` installed in that directory.

Technical summary: `WorkspaceRouter.routeUnattached` checks `isRoutable` and starts the child with `resolveChildCommand(root, { ownEntryOnly: true })` when the target is outside the client's roots and the allowlist.
