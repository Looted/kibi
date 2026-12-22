---
"@getkibi/plugin-sdk": patch
"@getkibi/cli": patch
---

<!-- release: fix -->

**Preserve `this`-binding for class-based capability plugins and add mapped `OperationRegistry`.** Fixed `@getkibi/plugin-sdk`'s capability validators so class-based plugins no longer lose `this` when methods are extracted, replaced duplicated capability-dispatch blocks with an exhaustive mapped `CapabilityValidatorMap`, removed `bivarianceHack` from `OperationSpec`, and added branded domain primitives (`EntityId`, `Sha256Hash`, `WorkspaceRelPath`, `IsoTimestamp`).

Technical summary:
- Bound extracted capability methods with `.bind(value)` across `semanticClassifier`, `ontologyPack`, `symbolExtractor`, `symbolExtractorV2`, `vocabularyAlignment`, and `searchHints` in `packages/plugin-sdk/src/validate.ts` and `packages/plugin-sdk/src/validate-search-hints.ts`.
- Replaced manual capability dispatch and duplicate-ID checks in `validateKibiPlugin` with a compile-time exhaustive `CapabilityValidatorMap`.
- Removed `bivarianceHack` from `OperationSpec`, exported mapped `OperationRegistry` / `OperationInputOf` / `OperationOutputOf` types in `packages/cli/src/public/operations/catalog.ts`, and added branded domain types in `packages/cli/src/public/types/branded.ts`.
