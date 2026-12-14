import { afterEach, describe, expect, spyOn, test } from "bun:test";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import * as discovery from "../../../src/commands/sync/discovery.js";
import * as extraction from "../../../src/commands/sync/extraction.js";
import type { PrologPort } from "../../../src/public/operations/runtime-types.js";
import { collectSourceRelationshipParityViolations } from "../../../src/public/operations/source-relationship-parity.js";
import {
  createGitWorkspace,
  isolateKibiEnv,
  removeTempDir,
} from "../../helpers/in-process-workspace.js";

const spies: Array<{ mockRestore: () => void }> = [];
const restores: Array<() => void> = [];
const roots: string[] = [];

afterEach(() => {
  for (const spy of spies.splice(0)) spy.mockRestore();
  for (const restore of restores.splice(0)) restore();
  for (const root of roots.splice(0)) removeTempDir(root);
});

function prolog(rows: (goal: string) => string): PrologPort {
  return {
    query: async (goal: string) => ({
      success: true,
      bindings: { Rows: rows(goal) },
    }),
    nextSolution: async () => null,
    save: async () => ({ success: true, bindings: {} }),
  };
}

function workspace(): string {
  restores.push(isolateKibiEnv());
  const root = createGitWorkspace();
  roots.push(root);
  return root;
}

describe("source discovery failures", () => {
  test("name the repair that applies to a refused discovery", async () => {
    const root = workspace();
    const spy = spyOn(discovery, "discoverSourceFiles").mockRejectedValue(
      new Error("Pending source receipt escapes workspace: ../x"),
    );
    spies.push(spy);
    const [violation] = await collectSourceRelationshipParityViolations(
      root,
      prolog(() => "[]"),
    );
    expect(violation?.entityId).toBe("source-discovery");
    expect(violation?.suggestion).toBe(
      "Repair the authored sources named in the message (restore or rewrite the entity with kb_upsert, or run 'kibi branch recover --apply' for sources removed on purpose), then rerun kb_check; do not ignore missing authored inputs.",
    );
  });

  test("a non-Error refusal is reported by its text", async () => {
    const root = workspace();
    spies.push(
      spyOn(discovery, "discoverSourceFiles").mockRejectedValue("plain"),
    );
    const [violation] = await collectSourceRelationshipParityViolations(
      root,
      prolog(() => "[]"),
    );
    expect(violation?.description).toContain(": plain");
  });
});

describe("quarantined sources", () => {
  test("relationships with an endpoint in a quarantined source are not parity findings", async () => {
    const root = workspace();
    mkdirSync(path.join(root, ".kb", "requirements"), { recursive: true });
    writeFileSync(
      path.join(root, ".kb", "requirements", "REQ-Q.md"),
      "---\nid: REQ-Q\ntitle: Quarantined\n---\n",
    );
    spies.push(
      spyOn(discovery, "discoverSourceFiles").mockImplementation(
        async (_cwd, options) => {
          options?.quarantined?.push({
            source: ".kb/requirements/REQ-Q.md",
            code: "PENDING_SOURCE_HASH_DRIFT",
            message: "drifted",
            fix: "git add it",
            blockedRelationships: 0,
          });
          return {
            markdownFiles: [],
            manifestFiles: [],
            relationshipsDir: path.join(root, ".kb", "relationships"),
            recoveredPendingReceiptPaths: [],
          };
        },
      ),
    );
    const entity = (id: string) => ({
      id,
      type: "req",
      title: id,
      status: "open",
      created_at: "2026-09-05T00:00:00Z",
      updated_at: "2026-09-05T00:00:00Z",
      source: `docs/${id}.md`,
    });
    spies.push(
      spyOn(extraction, "processExtractions").mockResolvedValue({
        results: [
          {
            entity: entity("REQ-1"),
            relationships: [
              { type: "depends_on", from: "REQ-1", to: "REQ-Q" },
              { type: "depends_on", from: "REQ-1", to: "REQ-2" },
            ],
          },
        ],
        failedCacheKeys: new Set(),
        errors: [
          {
            file: path.join(root, ".kb/requirements/REQ-X.md"),
            message: "bad",
          },
        ],
        failures: [],
      } as never),
    );
    const violations = await collectSourceRelationshipParityViolations(
      root,
      prolog((goal) =>
        goal.includes("kb_relationship(depends_on,")
          ? "[['REQ-1','REQ-Q','docs/REQ-1.md']]"
          : "[]",
      ),
    );
    expect(violations.map((violation) => violation.evidence)).toStrictEqual([
      {
        direction: "authored_to_compiled",
        relationship: { type: "depends_on", from: "REQ-1", to: "REQ-2" },
      },
    ]);
  });
});

describe("untracked endpoints", () => {
  test("a missing relationship names the untracked file that declares it", async () => {
    const root = workspace();
    mkdirSync(path.join(root, ".kb", "requirements"), { recursive: true });
    writeFileSync(
      path.join(root, ".kb", "requirements", "REQ-1.md"),
      "---\nid: REQ-1\ntitle: One\n---\n",
    );
    spies.push(
      spyOn(discovery, "discoverSourceFiles").mockResolvedValue({
        markdownFiles: [],
        manifestFiles: [],
        pendingReceipts: [],
      } as never),
    );
    const entity = (id: string) => ({
      id,
      type: "req",
      title: id,
      status: "open",
      created_at: "2026-09-05T00:00:00Z",
      updated_at: "2026-09-05T00:00:00Z",
      source: `docs/${id}.md`,
    });
    spies.push(
      spyOn(extraction, "processExtractions").mockResolvedValue({
        results: [
          {
            entity: entity("REQ-1"),
            relationships: [{ type: "depends_on", from: "REQ-1", to: "REQ-2" }],
          },
          {
            entity: entity("REQ-3"),
            relationships: [{ type: "depends_on", from: "REQ-3", to: "REQ-4" }],
          },
        ],
        failedCacheKeys: new Set(),
        errors: [],
        failures: [],
      } as never),
    );
    const violations = await collectSourceRelationshipParityViolations(
      root,
      prolog((goal) =>
        goal.includes("kb_relationship(relates_to,")
          ? "[['REQ-8','REQ-9','docs/REQ-8.md']]"
          : "[]",
      ),
    );
    const byFrom = Object.fromEntries(
      violations.map((violation) => [violation.entityId, violation]),
    );
    expect(byFrom["REQ-1"]?.suggestion).toBe(
      "REQ-1 is declared in .kb/requirements/REQ-1.md, which Git does not track and no pending-source receipt covers, so sync never compiles it. Run 'git add .kb/requirements/REQ-1.md' (staging is enough) or rewrite the entity with kb_upsert, then run kibi sync and rerun kb_check.",
    );
    expect(byFrom["REQ-1"]?.evidence).toStrictEqual({
      direction: "authored_to_compiled",
      relationship: { type: "depends_on", from: "REQ-1", to: "REQ-2" },
      untrackedSources: [
        { entityId: "REQ-1", file: ".kb/requirements/REQ-1.md" },
      ],
    });
    expect(byFrom["REQ-3"]?.suggestion).toStartWith("Run kibi sync");
    expect(byFrom["REQ-8"]?.evidence).toStrictEqual({
      direction: "compiled_to_authored",
      relationship: { type: "relates_to", from: "REQ-8", to: "REQ-9" },
    });
  });
});
