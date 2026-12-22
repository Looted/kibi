---
"@getkibi/mcp": patch
---

<!-- release: fix -->

**MCP tool responses and workspace router pool avoid unnecessary exceptions and allocations.** Avoid throwing and catching `RangeError` on normal MCP tool responses when checking for unlisted routes under restricted tool profiles, and skip unnecessary array allocation and sorting when the workspace router child pool is below capacity.

Replaced `getSpec` exception-based filtering in `withUnlistedRoutes` with a non-throwing `OPERATION_CATALOG` lookup map, short-circuited `WorkspaceRouter.evictIfFull` when `excess <= 0`, and tightened `readDeclaredBin` package-name checking.
