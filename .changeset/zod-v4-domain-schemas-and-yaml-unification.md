---
"@getkibi/cli": patch
"@getkibi/core": patch
"@getkibi/runtime": patch
---

<!-- release: internal -->

**Single Zod v4 domain schema and unified YAML engine.** Consolidated Kibi's entity and relationship domain definitions into a single Zod v4 source of truth that generates `packages/core/schema/entities.pl`, `packages/core/schema/relationships.pl`, `entity.schema.json`, and the shared `ENTITY_FIELD_CODEC`, while standardizing CLI and runtime YAML/frontmatter parsing onto `yaml` v2 (`js-yaml` and `gray-matter` removed).

Technical summary:
- Added `packages/cli/src/public/schemas/domain-zod.ts` defining canonical Zod v4 entity/relationship schemas, `ENTITY_FIELD_CODEC`, and deterministic Prolog schema generators checked on every build via `scripts/generate-entity-schema.mjs --check`.
- Replaced duplicated field-serialization lists in `packages/cli/src/operations/mutation/serialization.ts`, `packages/cli/src/commands/sync/persistence.ts`, and `packages/cli/src/traceability/temp-kb.ts` with `ENTITY_FIELD_CODEC`.
- Standardized YAML and frontmatter parsing across `@getkibi/cli` and `@getkibi/runtime` onto `yaml` (`^2.9.1`) via `packages/cli/src/utils/yaml-frontmatter.ts`, removing `js-yaml`, `gray-matter`, and the shadow `packages/cli/src/types/js-yaml.d.ts` declaration.
