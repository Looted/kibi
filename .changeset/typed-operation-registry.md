---
"@getkibi/cli": minor
"@getkibi/runtime": minor
"@getkibi/mcp": patch
---

<!-- release: behaviour -->

**Operation specs are typed by operation name, and some TypeScript callers need a cast.** `getSpec` with a literal name now returns that operation's input and output types. `getSpec` with a name typed as `OperationName`, and each element of `listSpecs()`, return `AnyResolvedOperationSpec`, whose `execute` takes `never`: TypeScript code that runs specs chosen at run time must validate the input and cast it.

Technical summary: `OperationSpec` no longer accepts any input type through a bivariant `execute`, so a spec with a specific input is not assignable to the default `OperationSpec`; use `AnyOperationSpec` for a mixed list. `@getkibi/cli/operations` and `@getkibi/runtime` export `OperationRegistry`, `OperationInputOf` and `OperationOutputOf`. No JavaScript behaviour changes.
