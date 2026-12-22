import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const checkOnly = process.argv.includes("--check");

async function syncGeneratedFile(relativeTarget, expected, label) {
  const target = path.join(root, relativeTarget);
  if (checkOnly) {
    const current = await readFile(target, "utf8");
    if (current !== expected) {
      throw new Error(
        `${label} (${relativeTarget}) is out of date; run \`bun --filter @getkibi/cli run schema:generate\``,
      );
    }
  } else {
    await writeFile(target, expected, "utf8");
  }
}

const entityModuleUrl = new URL(
  "../packages/cli/dist/public/schemas/entity.js",
  import.meta.url,
);
const loadedEntity = await import(entityModuleUrl.href);
const schema = loadedEntity.default ?? loadedEntity.entitySchema;
if (!schema || typeof schema !== "object") {
  throw new Error("Runtime entity schema export is missing");
}
await syncGeneratedFile(
  "packages/cli/src/schemas/entity.schema.json",
  `${JSON.stringify(schema, null, 2)}\n`,
  "Static entity schema",
);

const domainZodUrl = new URL(
  "../packages/cli/dist/public/schemas/domain-zod.js",
  import.meta.url,
);
const loadedDomain = await import(domainZodUrl.href);
if (
  typeof loadedDomain.generateEntitiesProlog !== "function" ||
  typeof loadedDomain.generateRelationshipsProlog !== "function"
) {
  throw new Error("Domain Zod Prolog generators are missing");
}
await syncGeneratedFile(
  "packages/core/schema/entities.pl",
  loadedDomain.generateEntitiesProlog(),
  "Prolog entity schema",
);
await syncGeneratedFile(
  "packages/core/schema/relationships.pl",
  loadedDomain.generateRelationshipsProlog(),
  "Prolog relationship schema",
);
