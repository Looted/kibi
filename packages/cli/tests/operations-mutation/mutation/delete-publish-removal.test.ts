/*
 Kibi — repo-local, per-branch, queryable long-term memory for software projects
 Copyright (C) 2026 Piotr Franczyk

 This program is free software: you can redistribute it and/or modify
 it under the terms of the GNU Affero General Public License as published by
 the Free Software Foundation, either version 3 of the License, or
 (at your option) any later version.

 This program is distributed in the hope that it will be useful,
 but WITHOUT ANY WARRANTY; without even the implied warranty of
 MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 GNU Affero General Public License for more details.

 You should have received a copy of the GNU Affero General Public License
 along with this program.  If not, see <https://www.gnu.org/licenses/>.
 */

import { afterEach, describe, expect, spyOn, test } from "bun:test";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import {
  type RelationshipRemovalPreflight,
  publishRelationshipRemovalFiles,
} from "../../../src/operations/mutation/delete.js";
import { nodeFilesystem } from "../../../src/public/operations/node-ports.js";
import type {
  FilesystemPort,
  OperationContext,
} from "../../../src/public/operations/runtime-types.js";
import * as shards from "../../../src/relationships/shards.js";
import { scratch } from "../../operations-coverage/helpers.js";

const sha = (text: string) => createHash("sha256").update(text).digest("hex");

const EDGE = { type: "relates_to", from: "FACT-a", to: "FACT-b" } as const;
const OTHER = { type: "relates_to", from: "FACT-a", to: "FACT-c" } as const;

const spies: { mockRestore: () => void }[] = [];
const cleanups: (() => void)[] = [];
afterEach(() => {
  for (const spy of spies.splice(0)) spy.mockRestore();
  for (const cleanup of cleanups.splice(0)) cleanup();
});

function setup(fsPort: FilesystemPort = nodeFilesystem) {
  const ws = scratch({ "docs/a.md": "before-a\n" }, "kibi-publish-removal-");
  cleanups.push(ws.cleanup);
  const kb = path.join(ws.root, ".kb");
  for (const edge of [EDGE, OTHER]) {
    shards.appendRelationship(kb, {
      ...edge,
      created_at: "2026-01-01T00:00:00.000Z",
      created_by: "test",
      source: "test",
    });
  }
  const shardPath = shards.computeShardPath(kb, EDGE.from);
  const context = {
    workspaceRoot: ws.root,
    signal: new AbortController().signal,
    clock: () => new Date("2026-01-02T00:00:00.000Z"),
    fs: fsPort,
  } as unknown as OperationContext;
  const removal = (
    patches: Record<string, { before: string; after: string }> = {},
  ): RelationshipRemovalPreflight => ({
    storePath: path.join(kb, "branches", "main"),
    shardRoot: kb,
    preflight: [EDGE],
    liveByKey: new Map(),
    sourcePatches: new Map(Object.entries(patches)),
    errors: [],
    errorCodes: [],
  });
  return { ws, kb, shardPath, context, removal };
}

describe("publishRelationshipRemovalFiles", () => {
  test("removes the edge from its shard and the authored document, and reports each write with hashes", async () => {
    const { ws, shardPath, context, removal } = setup();
    const shardBefore = readFileSync(shardPath, "utf8");
    const published = await publishRelationshipRemovalFiles(
      removal({ "docs/a.md": { before: "before-a\n", after: "after-a\n" } }),
      context,
    );
    const shardAfter = readFileSync(shardPath, "utf8");
    expect(shardAfter).not.toBe(shardBefore);
    expect(shardAfter).not.toContain("FACT-b");
    expect(shardAfter).toContain("FACT-c");
    expect(readFileSync(path.join(ws.root, "docs/a.md"), "utf8")).toBe(
      "after-a\n",
    );
    expect(published.sourceWrites).toEqual([
      {
        path: path.relative(ws.root, shardPath).split(path.sep).join("/"),
        mode: "write",
        beforeHash: sha(shardBefore),
        afterHash: sha(shardAfter),
        created: false,
      },
      {
        path: "docs/a.md",
        mode: "write",
        beforeHash: sha("before-a\n"),
        afterHash: sha("after-a\n"),
        created: false,
      },
    ]);
    // No temporary publish file is left behind.
    expect(readdirSync(path.join(ws.root, "docs"))).toEqual(["a.md"]);
  });

  test("rollback restores the shard bytes and the authored document", async () => {
    const { ws, shardPath, context, removal } = setup();
    const shardBefore = readFileSync(shardPath, "utf8");
    const published = await publishRelationshipRemovalFiles(
      removal({ "docs/a.md": { before: "before-a\n", after: "after-a\n" } }),
      context,
    );
    await published.rollback();
    expect(readFileSync(shardPath, "utf8")).toBe(shardBefore);
    expect(readFileSync(path.join(ws.root, "docs/a.md"), "utf8")).toBe(
      "before-a\n",
    );
  });

  test("publishes by writing the target and removing the temporary file when the filesystem cannot rename", async () => {
    const unlinked: string[] = [];
    const port: FilesystemPort = {
      readFile: nodeFilesystem.readFile,
      writeFile: nodeFilesystem.writeFile,
      mkdir: nodeFilesystem.mkdir,
      stat: nodeFilesystem.stat,
      unlink: async (file) => {
        unlinked.push(file);
        await nodeFilesystem.unlink?.(file);
      },
    };
    const { ws, context, removal } = setup(port);
    await publishRelationshipRemovalFiles(
      removal({ "docs/a.md": { before: "before-a\n", after: "after-a\n" } }),
      context,
    );
    expect(readFileSync(path.join(ws.root, "docs/a.md"), "utf8")).toBe(
      "after-a\n",
    );
    expect(unlinked).toHaveLength(1);
    expect(unlinked[0]).toContain("docs/a.md.kibi-relationship-");
    expect(readdirSync(path.join(ws.root, "docs"))).toEqual(["a.md"]);
  });

  test("does not report a shard whose bytes did not change, and reports a new shard with a null before-hash", async () => {
    const { ws, kb, shardPath, context, removal } = setup();
    const created = path.join(kb, "relationships", "zz.yaml");
    const untouched = shardPath;
    spies.push(
      spyOn(shards, "removeRelationshipsFromShards").mockImplementation(
        (_root, selectors) => {
          writeFileSync(created, "- new\n");
          return selectors.map((selector) => ({
            selector,
            shardPaths: [untouched, untouched, created],
            sources: [],
            removed: true,
          }));
        },
      ),
    );
    const published = await publishRelationshipRemovalFiles(removal(), context);
    expect(published.sourceWrites).toEqual([
      {
        path: path.relative(ws.root, created).split(path.sep).join("/"),
        mode: "write",
        beforeHash: null,
        afterHash: sha("- new\n"),
        created: false,
      },
    ]);
  });

  test("restores the shards and names the failure when the shard removal throws", async () => {
    const { shardPath, context, removal } = setup();
    const before = readFileSync(shardPath, "utf8");
    spies.push(
      spyOn(shards, "removeRelationshipsFromShards").mockImplementation(() => {
        writeFileSync(shardPath, "half written\n");
        throw new Error("shard disk full");
      }),
    );
    await expect(
      publishRelationshipRemovalFiles(removal(), context),
    ).rejects.toThrow(
      "Relationship shard update failed before compiled mutation: shard disk full",
    );
    expect(readFileSync(shardPath, "utf8")).toBe(before);
  });

  test("asks for reconciliation when the shard removal and its rollback both fail", async () => {
    const { ws, kb, context, removal } = setup();
    spies.push(
      spyOn(shards, "removeRelationshipsFromShards").mockImplementation(() => {
        // Make the restore fail: its target directory is gone.
        rmSync(path.join(kb, "relationships"), {
          recursive: true,
          force: true,
        });
        throw new Error("first failure");
      }),
    );
    const failure = await publishRelationshipRemovalFiles(
      removal(),
      context,
    ).catch((error: Error) => error);
    expect(failure).toBeInstanceOf(Error);
    expect((failure as Error).message).toMatch(
      /^reconciliation_required: relationship shard preflight failed and rollback failed \(.+\)$/,
    );
    expect(ws.root).toBeTruthy();
  });

  test("restores the shards and sources, and names the failure, when a source write fails", async () => {
    const real = nodeFilesystem;
    let writes = 0;
    let failed = false;
    const port: FilesystemPort = {
      ...real,
      writeFile: async (file, data) => {
        writes += 1;
        // The second authored document fails once; the first was already
        // written, and the rollback then rewrites both.
        if (file.includes("docs/b.md") && !failed) {
          failed = true;
          throw new Error("source disk full");
        }
        await real.writeFile(file, data);
      },
    };
    const { ws, shardPath, context, removal } = setup(port);
    writeFileSync(path.join(ws.root, "docs/b.md"), "before-b\n");
    const shardBefore = readFileSync(shardPath, "utf8");
    await expect(
      publishRelationshipRemovalFiles(
        removal({
          "docs/a.md": { before: "before-a\n", after: "after-a\n" },
          "docs/b.md": { before: "before-b\n", after: "after-b\n" },
        }),
        context,
      ),
    ).rejects.toThrow(
      "Relationship source update failed before compiled mutation: source disk full",
    );
    expect(writes).toBeGreaterThan(1);
    expect(readFileSync(shardPath, "utf8")).toBe(shardBefore);
    expect(readFileSync(path.join(ws.root, "docs/a.md"), "utf8")).toBe(
      "before-a\n",
    );
    expect(readFileSync(path.join(ws.root, "docs/b.md"), "utf8")).toBe(
      "before-b\n",
    );
    // The temporary files of the failed publish are removed too.
    expect(readdirSync(path.join(ws.root, "docs")).sort()).toEqual([
      "a.md",
      "b.md",
    ]);
  });

  test("asks for reconciliation when a source write and its rollback both fail", async () => {
    const real = nodeFilesystem;
    const port: FilesystemPort = {
      ...real,
      writeFile: async (file, data) => {
        if (file.includes("docs/a.md")) throw new Error("source write failed");
        await real.writeFile(file, data);
      },
    };
    const { context, removal } = setup(port);
    const failure = await publishRelationshipRemovalFiles(
      removal({ "docs/a.md": { before: "before-a\n", after: "after-a\n" } }),
      context,
    ).catch((error: Error) => error);
    expect((failure as Error).message).toMatch(
      /^reconciliation_required: relationship source update failed and rollback failed \(source write failed\)$/,
    );
  });
});
