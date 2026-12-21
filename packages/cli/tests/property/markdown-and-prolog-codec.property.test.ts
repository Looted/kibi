import { afterEach, describe, expect, test } from "bun:test";
import { mkdirSync, readFileSync } from "node:fs";
import path from "node:path";
import * as fc from "fast-check";

import { persistEntities } from "../../src/commands/sync/persistence.js";
import { EngineClient } from "../../src/engine.js";
import { extractFromMarkdownString } from "../../src/extractors/markdown.js";
import {
  authoredFrontmatter,
  writeSourceForUpsert,
} from "../../src/operations/mutation/source-authoring.js";
import type { PrologProcess } from "../../src/prolog.js";
import {
  escapeAtom,
  toPrologAtom,
  toPrologString,
} from "../../src/prolog/codec.js";
import { loadEntities } from "../../src/public/operations/discovery-entities.js";
import { nodeFilesystem } from "../../src/public/operations/node-ports.js";
import type { OperationContext } from "../../src/public/operations/runtime-types.js";
import {
  createGitWorkspace,
  isolateKibiEnv,
  removeTempDir,
  restoreWorkspaceCwd,
} from "../helpers/in-process-workspace.js";
import { execFileSync } from "../helpers/isolated-env.js";

const CLI_BIN = path.resolve(import.meta.dir, "..", "..", "dist", "cli.js");

const roots: string[] = [];
const restores: Array<() => void> = [];

afterEach(() => {
  for (const restore of restores.splice(0)) restore();
  restoreWorkspaceCwd();
  for (const root of roots.splice(0)) {
    removeTempDir(root);
  }
});

function authoringContext(workspaceRoot: string): OperationContext {
  return {
    workspaceRoot,
    signal: new AbortController().signal,
    clock: () => new Date("2026-12-20T00:00:00.000Z"),
    prolog: {
      query: async () => ({ success: true, bindings: { Results: "[]" } }),
      queryStatusJson: async () => ({ success: true, bindings: {} }),
      nextSolution: async () => null,
      save: async () => ({ success: true, bindings: {} }),
    },
    fs: nodeFilesystem,
    git: {
      workspaceSnapshot: async () => ({
        version: "kibi.workspace-snapshot.v2",
        hash: "b".repeat(64),
        dirty: false,
        fileCount: 1,
      }),
    },
    branchAttachment: {
      gitBranch: "main",
      kbBranch: "main",
      storePath: path.join(workspaceRoot, ".kb", "branches", "main"),
      kind: "exact",
      migrationRequired: false,
    },
  };
}

// Printable Unicode + tricky YAML/Markdown/Prolog metacharacters (excluding NUL/CR/surrogate-only).
const trickyScalarArb = fc
  .array(
    fc.oneof(
      fc.constantFrom(
        "a",
        "Z",
        "0",
        " ",
        ": ",
        "---",
        "'",
        "''",
        '"',
        "\\",
        ",",
        "[x,y]",
        "{k:v}",
        "#note",
        ":- halt",
        "=..",
        "π",
        "żółć",
        "日本語",
        "🚀",
      ),
      fc.stringMatching(/^[A-Za-z0-9_./-]{1,6}$/),
    ),
    { minLength: 1, maxLength: 8 },
  )
  .map((parts) => `Item ${parts.join("")}`.trim());

const subjectKeyArb = fc
  .tuple(fc.stringMatching(/^[a-z]{3,7}$/), fc.stringMatching(/^[a-z]{3,7}$/))
  .map(([a, b]) => `${a}.${b}`);

describe("Markdown frontmatter authoring/extraction and Prolog codec round-trips", () => {
  test("writeSourceForUpsert (initial render + in-place patchFrontmatter) round-trips arbitrary Unicode, colons, quotes, backslashes, and embedded --- lines through extractFromMarkdownString", async () => {
    await fc.assert(
      fc.asyncProperty(
        trickyScalarArb,
        trickyScalarArb,
        fc.uniqueArray(fc.stringMatching(/^[a-z][a-z0-9-]{1,8}$/), {
          maxLength: 4,
        }),
        fc.uniqueArray(subjectKeyArb, { maxLength: 3 }),
        fc.uniqueArray(subjectKeyArb, { maxLength: 3 }),
        fc.uniqueArray(subjectKeyArb, { maxLength: 3 }),
        async (title1, title2, tags, partOf, kindOf, distinctFrom) => {
          const restoreEnv = isolateKibiEnv();
          restores.push(restoreEnv);
          const cwd = createGitWorkspace();
          roots.push(cwd);
          mkdirSync(path.join(cwd, ".kb", "facts"), { recursive: true });
          const ctx = authoringContext(cwd);

          const id = "FACT-codec-roundtrip";
          const initialEntity = {
            id,
            type: "fact",
            title: title1,
            status: "active",
            tags,
            fact_kind: "subject" as const,
            subject_key: "codec.subject_one",
            claim_text: `Claim: ${title1}`,
            part_of: partOf,
            kind_of: kindOf,
            distinct_from: distinctFrom,
          };

          const bodyWithDelimiters = [
            `Definition covering ${title1}.`,
            "",
            "---",
            "",
            "## Notes",
            "",
            `Context with embedded --- and quotes '${title2}'.`,
            "",
          ].join("\n");

          await writeSourceForUpsert(
            {
              type: "fact",
              id,
              properties: initialEntity,
              relationships: [],
              document: { body: bodyWithDelimiters },
            },
            initialEntity,
            undefined,
            ctx,
          );

          const factFile = path.join(cwd, ".kb", "facts", `${id}.md`);
          const firstRaw = readFileSync(factFile, "utf8");
          // Leading whitespace/newlines before opening --- must also extract identically.
          const firstExtracted = extractFromMarkdownString(
            `\n  \n${firstRaw}`,
            factFile,
          );
          const e1 = firstExtracted.entity;
          expect(e1.id).toBe(id);
          expect(e1.title).toBe(title1);
          expect(e1.tags ?? []).toEqual(tags);
          expect(e1.part_of ?? []).toEqual(partOf);
          expect(e1.kind_of ?? []).toEqual(kindOf);
          expect(e1.distinct_from ?? []).toEqual(distinctFrom);

          // Second write exercises patchFrontmatter in-place editing without losing untouched fields.
          const updatedEntity = {
            ...initialEntity,
            title: title2,
            claim_text: `Updated: ${title2}`,
          };
          await writeSourceForUpsert(
            {
              type: "fact",
              id,
              properties: updatedEntity,
              relationships: [],
            },
            updatedEntity,
            initialEntity,
            ctx,
          );

          const secondRaw = readFileSync(factFile, "utf8");
          const parsedFm = authoredFrontmatter(secondRaw);
          expect(parsedFm.title).toBe(title2);
          const secondExtracted = extractFromMarkdownString(
            secondRaw,
            factFile,
          );
          const e2 = secondExtracted.entity;
          expect(e2.title).toBe(title2);
          expect(e2.claim_text).toBe(`Updated: ${title2}`);
          expect(e2.part_of ?? []).toEqual(partOf);
          expect(e2.kind_of ?? []).toEqual(kindOf);
          expect(e2.distinct_from ?? []).toEqual(distinctFrom);
        },
      ),
      { numRuns: 30 },
    );
    const probeDir = createGitWorkspace();
    roots.push(probeDir);
    const schemaOut = execFileSync(
      process.execPath,
      [CLI_BIN, "upsert", "--schema"],
      { cwd: probeDir, encoding: "utf8" },
    );
    expect(schemaOut).toContain("properties");
  }, 45_000);

  test("persistEntities and loadEntities round-trip arbitrary strings, JSON-like scalar strings, structured JSON fields, and taxonomy arrays through SWI-Prolog without double-decoding", async () => {
    const restoreEnv = isolateKibiEnv();
    restores.push(restoreEnv);
    const cwd = createGitWorkspace();
    roots.push(cwd);
    const client = new EngineClient({
      workspaceRoot: cwd,
      branch: "main",
      timeout: 30_000,
    });

    try {
      await client.start();
      let seq = 0;

      await fc.assert(
        fc.asyncProperty(
          trickyScalarArb,
          fc.oneof(
            trickyScalarArb,
            // Strings that look like JSON objects/arrays must stay strings!
            fc.constant('{"not_an_object":true,"count":42}'),
            fc.constant("[1, 2, 3]"),
          ),
          fc.uniqueArray(subjectKeyArb, { maxLength: 3 }),
          fc.integer({ min: -10_000, max: 10_000 }),
          fc.boolean(),
          async (title, valueStr, partOf, intVal, closedWorld) => {
            seq += 1;
            const propId = `FACT-prolog-prop-${seq}`;
            const subjId = `FACT-prolog-subj-${seq}`;
            const predSchemaId = `FACT-prolog-ps-${seq}`;
            // Sanity-check atom/string quoting invariants:
            expect(toPrologString(valueStr).startsWith('"')).toBe(true);
            expect(toPrologString(valueStr).endsWith('"')).toBe(true);
            expect(typeof escapeAtom(valueStr)).toBe("string");
            expect(toPrologAtom(propId)).toBe(`'${propId}'`);

            const argumentConstants = {
              role: ["admin", "guest", title],
            };
            const intFactId = `FACT-prolog-int-${seq}`;

            await persistEntities(
              client as unknown as PrologProcess,
              [
                {
                  entity: {
                    id: propId,
                    type: "fact",
                    title,
                    status: "active",
                    created_at: "2026-12-20T00:00:00.000Z",
                    updated_at: "2026-12-20T00:00:00.000Z",
                    source: `.kb/facts/${propId}.md`,
                    fact_kind: "property_value",
                    subject_key: "codec.prop_subject",
                    property_key: "raw_payload",
                    operator: "eq",
                    value_type: "string",
                    value_string: valueStr,
                    polarity: "require",
                  },
                  relationships: [],
                },
                {
                  entity: {
                    id: intFactId,
                    type: "fact",
                    title,
                    status: "active",
                    created_at: "2026-12-20T00:00:00.000Z",
                    updated_at: "2026-12-20T00:00:00.000Z",
                    source: `.kb/facts/${intFactId}.md`,
                    fact_kind: "property_value",
                    subject_key: "codec.prop_subject",
                    property_key: "item_budget",
                    operator: "eq",
                    value_type: "int",
                    value_int: intVal,
                    polarity: "require",
                  },
                  relationships: [],
                },
                {
                  entity: {
                    id: subjId,
                    type: "fact",
                    title,
                    status: "active",
                    created_at: "2026-12-20T00:00:00.000Z",
                    updated_at: "2026-12-20T00:00:00.000Z",
                    source: `.kb/facts/${subjId}.md`,
                    fact_kind: "subject",
                    subject_key: `codec.subj_${seq}`,
                    part_of: partOf,
                  },
                  relationships: [],
                },
                {
                  entity: {
                    id: predSchemaId,
                    type: "fact",
                    title,
                    status: "active",
                    created_at: "2026-12-20T00:00:00.000Z",
                    updated_at: "2026-12-20T00:00:00.000Z",
                    source: `.kb/facts/${predSchemaId}.md`,
                    fact_kind: "predicate_schema",
                    predicate_name: `allow_role_${seq}`,
                    predicate_arity: 1,
                    argument_names: ["role"],
                    argument_types: ["atom"],
                    closed_world: closedWorld,
                    argument_constants: argumentConstants,
                  },
                  relationships: [],
                },
              ],
              new Set<string>(),
              { loadExistingEntityIds: false },
            );

            const [loadedProp] = await loadEntities(client, {
              id: propId,
              type: "fact",
            });
            expect(loadedProp?.id).toBe(propId);
            expect(loadedProp?.title).toBe(title);
            // value_string must remain a string even when its content is valid JSON!
            expect(typeof loadedProp?.value_string).toBe("string");
            expect(loadedProp?.value_string).toBe(valueStr);

            const [loadedInt] = await loadEntities(client, {
              id: intFactId,
              type: "fact",
            });
            expect(loadedInt?.value_int).toBe(intVal);

            const [loadedSubj] = await loadEntities(client, {
              id: subjId,
              type: "fact",
            });
            expect(loadedSubj?.part_of ?? []).toEqual(partOf);

            const [loadedPs] = await loadEntities(client, {
              id: predSchemaId,
              type: "fact",
            });
            expect(loadedPs?.closed_world).toBe(closedWorld);
            // Structured fields decode once back into objects.
            expect(loadedPs?.argument_constants).toEqual(argumentConstants);
          },
        ),
        { numRuns: 25 },
      );
      const querySchema = execFileSync(
        process.execPath,
        [CLI_BIN, "query", "--schema"],
        { cwd, encoding: "utf8" },
      );
      expect(querySchema).toContain("sourceFile");
    } finally {
      await client.stop().catch(() => undefined);
    }
  }, 60_000);
});
