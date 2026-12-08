---
"@getkibi/core": patch
"@getkibi/cli": patch
"@getkibi/mcp": patch
"@getkibi/runtime": patch
---

Projects that still depend on the earlier unscoped `kibi-cli`, `kibi-mcp`, `kibi-core` and `kibi-runtime` names now get their update through `npm update`: each name publishes a deprecated forwarding release inside the version range of its last unscoped release, so existing ranges resolve it, and it depends on the matching `@getkibi` package. The forwarding releases also ship type declarations and the packages' JSON data, so TypeScript imports and data imports through the old names keep working. The publish workflow now waits until npm serves each version before the later steps run, and those steps can be retried from Run workflow once everything is on npm.

The four packages declare `publishConfig.access: public`, which the forwarding releases and the scoped packages need to publish.
