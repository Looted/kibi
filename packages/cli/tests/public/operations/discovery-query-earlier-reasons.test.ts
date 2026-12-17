import { describe, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

import { executeQuery } from "../../../src/public/operations/discovery-executors.js";
import { nodeFilesystem } from "../../../src/public/operations/node-ports.js";
import type { OperationContext } from "../../../src/public/operations/runtime-types.js";

const ITEM = "Test pallets are left untouched.";

function write(root: string, relative: string, content: string): void {
  const target = path.join(root, relative);
  mkdirSync(path.dirname(target), { recursive: true });
  writeFileSync(target, content);
}

function requirement(
  root: string,
  id: string,
  front: string,
  supersedes: string[] = [],
): void {
  write(
    root,
    `.kb/requirements/${id}.md`,
    `---\nid: ${id}\ntitle: ${id} title\nstatus: ${front}\n---\n`,
  );
  if (supersedes.length > 0)
    write(
      root,
      `.kb/relationships/${createHash("sha256").update(id).digest("hex").slice(0, 2)}.yaml`,
      `relationships:\n${supersedes
        .map((to) => `  - type: supersedes\n    from: ${id}\n    to: ${to}\n`)
        .join("")}`,
    );
}

async function query(root: string, id: string) {
  const rows = [{ id, type: "req", title: `${id} title`, status: "open" }];
  const result = await executeQuery({ type: "req", id }, {
    workspaceRoot: root,
    signal: new AbortController().signal,
    clock: () => new Date("2026-12-02T00:00:00Z"),
    fs: nodeFilesystem,
    prolog: {
      query: async () => ({ success: true, bindings: {} }),
      queryEntities: async () => ({ entities: rows, count: rows.length }),
    },
  } as unknown as OperationContext);
  return {
    text: result.content.map((part) => part.text).join("\n"),
    entities: (
      result.structuredContent as unknown as {
        entities: Array<Record<string, unknown>>;
      }
    ).entities,
  };
}

describe("kb_query shows the reasons of the requirements a current one replaced", () => {
  test("each row lists them in its data and in the answer's text, saying when none is recorded", async () => {
    const root = mkdtempSync(path.join(os.tmpdir(), "kibi-query-earlier-"));
    try {
      write(
        root,
        ".kb/requirements/REQ-old-said.md",
        `---\nid: REQ-old-said\ntitle: Old\nstatus: closed\nrests_on:\n  - ${ITEM}\nrationale: Staff forget to unload them.\n---\n`,
      );
      requirement(root, "REQ-old-bare", "closed");
      requirement(root, "REQ-both", "open", ["REQ-old-said"]);
      requirement(root, "REQ-bare-only", "open", ["REQ-old-bare"]);
      requirement(root, "REQ-plain", "open");
      const both = await query(root, "REQ-both");
      expect(both.entities[0]?.earlierReasons).toEqual([
        { id: "REQ-old-said", reason: "Staff forget to unload them." },
      ]);
      expect(both.entities[0]?.stillRestedOn).toEqual([
        { from: "REQ-old-said", items: [ITEM] },
      ]);
      expect(both.text).toContain("REQ-both: still rested on by REQ-old-said");
      expect(both.text).toContain(
        'REQ-both: earlier reasons: REQ-old-said (superseded): "Staff forget to unload them.".',
      );
      const bare = await query(root, "REQ-bare-only");
      expect(bare.entities[0]?.earlierReasons).toEqual([
        { id: "REQ-old-bare" },
      ]);
      expect(bare.entities[0]?.stillRestedOn).toBeUndefined();
      expect(bare.text).toContain(
        "REQ-bare-only: earlier reasons: REQ-old-bare (superseded): reason not recorded.",
      );
      const plain = await query(root, "REQ-plain");
      expect(plain.entities[0]?.earlierReasons).toBeUndefined();
      expect(plain.text).not.toContain("earlier reasons");
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
