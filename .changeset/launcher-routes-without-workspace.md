---
"kibi-antigravity": patch
"@getkibi/mcp": patch
---

<!-- release: fix -->

**Kibi's tools are listed even when the host sends no workspace.** A globally installed Antigravity plugin starts its MCP launcher outside any project, and a client that sends no MCP roots left the launcher with no workspace, so it listed no tools and the agent fell back to the CLI. Now the launcher starts a `kibi-mcp` with no workspace of its own (`KIBI_MCP_NO_WORKSPACE=1`): it lists Kibi's tools, runs each call in the workspace named by that call's `workspaceRoot`, and answers a call that names none with an error that asks for `workspaceRoot`. A client that sends roots, or a working directory inside a Kibi project, attaches as before.

Technical summary: `serveDeferred` (`antigravity/bin/mcp-launcher.cjs`) starts the workspace-less child, resolved from the plugin directory then PATH, instead of going silent when the client declares no roots, roots/list times out, or no root owns a project; it stays silent only when no `kibi-mcp` can be started. `WorkspaceRouter` (`mcp/src/server/workspace-router.ts`) gains an unattached mode that routes every call through its child pool and returns a refusal (`isError`) instead of answering from another workspace.
