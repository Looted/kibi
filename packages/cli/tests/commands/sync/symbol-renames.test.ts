import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import * as path from "node:path";
import {
  describeMovedSymbolLinks,
  moveRenamedSymbolLinks,
} from "../../../src/commands/sync/symbol-renames.js";
import {
  coordinateIdentityHash,
  coordinateSourceHash,
  writeCoordinateArtifact,
} from "../../../src/extractors/symbol-coordinates.js";
import {
  createTempDir,
  git,
  removeTempDir,
} from "../../helpers/in-process-workspace.js";

const SERVICE = `import { sendPayout } from "./payout";

export function assertWithinRefundQuota(userId: string): boolean {
  return countRefundsToday(userId) >= 10;
}

export function countRefundsToday(userId: string): number {
  return sendPayout(userId).length;
}

export function issueRefund(userId: string): void {
  if (assertWithinRefundQuota(userId)) throw new Error("limit");
}
`;

const MANIFEST = `symbols:
  - id: SYM-service-check-limit
    title: assertWithinRefundQuota
    sourceFile: src/service.ts
    status: active
    relationships:
      - type: implements
        target: REQ-refund-limit
  - id: SYM-service-count
    title: countRefundsToday
    sourceFile: src/service.ts
    status: active
    relationships:
      - type: implements
        target: REQ-refund-limit
`;

let root: string;
let manifest: string;

function commit(message: string): void {
  git(root, "add -A");
  git(root, `commit --no-verify -q -m "${message}"`);
}

function write(file: string, content: string): void {
  mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  writeFileSync(path.join(root, file), content);
}

beforeEach(() => {
  root = createTempDir("kibi-symbol-renames-");
  git(root, "init -b main --template=");
  git(root, "config user.email 'test@test.com'");
  git(root, "config user.name 'Kibi Test'");
  write("src/service.ts", SERVICE);
  write(".kb/symbols.yaml", MANIFEST);
  manifest = path.join(root, ".kb/symbols.yaml");
  commit("base");
});

afterEach(() => removeTempDir(root));

describe("moveRenamedSymbolLinks", () => {
  test("a committed rename of a function and its helper keeps their links under the new names", () => {
    write(
      "src/service.ts",
      SERVICE.replaceAll(
        "assertWithinRefundQuota",
        "isWithinRefundQuota",
      ).replaceAll("countRefundsToday", "countRefundsSent"),
    );
    commit("rename");

    const moved = moveRenamedSymbolLinks(manifest, root);

    expect(moved.map((row) => [row.id, row.from, row.to])).toEqual([
      [
        "SYM-service-check-limit",
        "assertWithinRefundQuota",
        "isWithinRefundQuota",
      ],
      ["SYM-service-count", "countRefundsToday", "countRefundsSent"],
    ]);
    const text = readFileSync(manifest, "utf8");
    expect(text).toContain("title: isWithinRefundQuota");
    expect(text).toContain("title: countRefundsSent");
    expect(text).toContain("id: SYM-service-check-limit");
    expect(text).toContain("target: REQ-refund-limit");
    expect(
      describeMovedSymbolLinks(moved[0] as never, root, manifest),
    ).toContain("assertWithinRefundQuota renamed to isWithinRefundQuota");
  });

  test("a linked function whose body changed only because an unlinked helper it calls was renamed too keeps its links", () => {
    write(
      ".kb/symbols.yaml",
      MANIFEST.slice(0, MANIFEST.indexOf("  - id: SYM-service-count")),
    );
    commit("only the first is linked");
    write(
      "src/service.ts",
      SERVICE.replaceAll(
        "assertWithinRefundQuota",
        "isWithinRefundQuota",
      ).replaceAll("countRefundsToday", "countRefundsSent"),
    );
    commit("rename both");

    const moved = moveRenamedSymbolLinks(manifest, root);

    expect(moved.map((row) => [row.id, row.from, row.to])).toEqual([
      [
        "SYM-service-check-limit",
        "assertWithinRefundQuota",
        "isWithinRefundQuota",
      ],
    ]);
    expect(readFileSync(manifest, "utf8")).toContain(
      "title: isWithinRefundQuota",
    );
  });

  test("an uncommitted rename is moved too, and a second run changes nothing", () => {
    write(
      "src/service.ts",
      SERVICE.replaceAll("countRefundsToday", "countRefundsSent"),
    );

    expect(moveRenamedSymbolLinks(manifest, root)).toHaveLength(1);
    expect(moveRenamedSymbolLinks(manifest, root)).toEqual([]);
  });

  test("a rename together with a git file move moves the file path as well", () => {
    git(root, "mv src/service.ts src/refunds.ts");
    write(
      "src/refunds.ts",
      SERVICE.replaceAll("countRefundsToday", "countRefundsSent"),
    );
    commit("move and rename");

    const moved = moveRenamedSymbolLinks(manifest, root);

    expect(moved.map((row) => row.to)).toEqual([
      "assertWithinRefundQuota",
      "countRefundsSent",
    ]);
    const text = readFileSync(manifest, "utf8");
    expect(text).not.toContain("src/service.ts");
    expect(text).toContain("sourceFile: src/refunds.ts");
    expect(
      describeMovedSymbolLinks(moved[1] as never, root, manifest),
    ).toContain("src/service.ts moved to src/refunds.ts");
  });

  test("a changed definition is not a rename and leaves the link alone", () => {
    write(
      "src/service.ts",
      SERVICE.replaceAll("countRefundsToday", "countRefundsSent").replace(
        ".length",
        ".length + 1",
      ),
    );
    commit("rename and change");

    expect(moveRenamedSymbolLinks(manifest, root)).toEqual([]);
    expect(readFileSync(manifest, "utf8")).toBe(MANIFEST);
  });

  test("two new names that fit one old definition leave the link alone", () => {
    write(
      "src/service.ts",
      `${SERVICE.replaceAll("countRefundsToday", "countSent")}
export function countSentToday(userId: string): number {
  return sendPayout(userId).length;
}
`,
    );
    commit("two candidates");

    expect(moveRenamedSymbolLinks(manifest, root)).toEqual([]);
    expect(readFileSync(manifest, "utf8")).toBe(MANIFEST);
  });

  test("two records sharing a title are not told apart and not moved", () => {
    write(
      ".kb/symbols.yaml",
      `${MANIFEST}${MANIFEST.split("\n").slice(1).join("\n").replace("SYM-service-count", "SYM-service-count-2")}`,
    );
    commit("duplicate titles");
    write(
      "src/service.ts",
      SERVICE.replaceAll("countRefundsToday", "countRefundsSent"),
    );

    expect(moveRenamedSymbolLinks(manifest, root)).toEqual([]);
  });

  test("a symbol with no links is not moved", () => {
    write(
      ".kb/symbols.yaml",
      `symbols:
  - id: SYM-service-count
    title: countRefundsToday
    sourceFile: src/service.ts
    status: active
`,
    );
    commit("unlinked");
    write(
      "src/service.ts",
      SERVICE.replaceAll("countRefundsToday", "countRefundsSent"),
    );

    expect(moveRenamedSymbolLinks(manifest, root)).toEqual([]);
  });

  test("a deleted file and a missing manifest move nothing", () => {
    git(root, "rm -q src/service.ts");
    expect(moveRenamedSymbolLinks(manifest, root)).toEqual([]);
    expect(
      moveRenamedSymbolLinks(path.join(root, ".kb/none.yaml"), root),
    ).toEqual([]);
  });
});

describe("moveRenamedSymbolLinks history reads", () => {
  let log: string;
  let originalPath: string | undefined;

  /** Puts a `git` ahead on PATH that records the subcommand of every call. */
  function recordGitCalls(): void {
    const realGit = execFileSync("which", ["git"], { encoding: "utf8" }).trim();
    const bin = path.join(root, "..", `${path.basename(root)}-bin`);
    mkdirSync(bin, { recursive: true });
    log = path.join(bin, "calls.log");
    writeFileSync(log, "");
    const shim = path.join(bin, "git");
    writeFileSync(
      shim,
      `#!/bin/sh\necho "$1" >> "${log}"\nexec "${realGit}" "$@"\n`,
    );
    chmodSync(shim, 0o755);
    originalPath = process.env.PATH;
    process.env.PATH = `${bin}${path.delimiter}${originalPath}`;
  }

  function gitCalls(): string[] {
    return readFileSync(log, "utf8").split("\n").filter(Boolean);
  }

  function bind(
    items: Array<{ id: string; title: string; reason?: string }>,
    file: string,
    bytes: string,
  ): void {
    const records: Record<string, never> = {};
    for (const item of items)
      (records as Record<string, unknown>)[item.id] = {
        sourceFile: file,
        sourceLine: 1,
        sourceColumn: 1,
        sourceEndLine: 1,
        sourceEndColumn: 2,
        identityHash: coordinateIdentityHash({
          id: item.id,
          title: item.title,
          sourceFile: file,
          granularity_reason: item.reason,
        }),
        sourceHash: coordinateSourceHash(bytes),
      };
    write(".kb/symbol-coordinates.yaml", writeCoordinateArtifact(records));
  }

  afterEach(() => {
    if (originalPath !== undefined) process.env.PATH = originalPath;
    originalPath = undefined;
  });

  const COARSE_MANIFEST = `symbols:
  - id: SYM-service-suite
    title: refund service behaviour
    sourceFile: src/service.ts
    granularity_reason: module-level-behavior
    status: active
    relationships:
      - type: implements
        target: REQ-refund-limit
`;

  test("a file holding only whole-file records is not searched for renames", () => {
    write(".kb/symbols.yaml", COARSE_MANIFEST);
    commit("coarse only");
    recordGitCalls();

    expect(moveRenamedSymbolLinks(manifest, root)).toEqual([]);
    expect(gitCalls()).toEqual([]);
  });

  test("a declaration renamed in a file that also holds a whole-file record keeps its links", () => {
    write(
      ".kb/symbols.yaml",
      COARSE_MANIFEST + MANIFEST.replace("symbols:\n", ""),
    );
    commit("coarse and declarations");
    write(
      "src/service.ts",
      SERVICE.replaceAll("countRefundsToday", "countRefundsSent"),
    );
    commit("rename");

    const moved = moveRenamedSymbolLinks(manifest, root);

    expect(moved.map((row) => [row.id, row.from, row.to])).toEqual([
      ["SYM-service-count", "countRefundsToday", "countRefundsSent"],
    ]);
    expect(readFileSync(manifest, "utf8")).toContain(
      "title: refund service behaviour",
    );
  });

  test("a legacy-link record is still searched for a rename", () => {
    write(
      ".kb/symbols.yaml",
      MANIFEST.replace(
        "    status: active\n    relationships:\n      - type: implements\n        target: REQ-refund-limit\n  - id: SYM-service-count",
        "    granularity_reason: legacy-link\n    status: active\n    relationships:\n      - type: implements\n        target: REQ-refund-limit\n  - id: SYM-service-count",
      ),
    );
    commit("legacy link");
    write(
      "src/service.ts",
      SERVICE.replaceAll(
        "assertWithinRefundQuota",
        "isWithinRefundQuota",
      ).replaceAll("countRefundsToday", "countRefundsSent"),
    );
    commit("rename");

    expect(moveRenamedSymbolLinks(manifest, root).map((row) => row.to)).toEqual(
      ["isWithinRefundQuota", "countRefundsSent"],
    );
  });

  test("a file whose every linked record is bound to its current bytes is not searched", () => {
    bind(
      [
        { id: "SYM-service-check-limit", title: "assertWithinRefundQuota" },
        { id: "SYM-service-count", title: "countRefundsToday" },
      ],
      "src/service.ts",
      SERVICE,
    );
    recordGitCalls();

    expect(moveRenamedSymbolLinks(manifest, root)).toEqual([]);
    expect(gitCalls()).toEqual([]);
  });

  test("a rename is found when the coordinates were bound to the file before the change", () => {
    bind(
      [
        { id: "SYM-service-check-limit", title: "assertWithinRefundQuota" },
        { id: "SYM-service-count", title: "countRefundsToday" },
      ],
      "src/service.ts",
      SERVICE,
    );
    write(
      "src/service.ts",
      SERVICE.replaceAll("countRefundsToday", "countRefundsSent"),
    );
    commit("rename");

    expect(moveRenamedSymbolLinks(manifest, root).map((row) => row.to)).toEqual(
      ["countRefundsSent"],
    );
  });

  test("a rename is found when only some records are bound to the current bytes", () => {
    const renamed = SERVICE.replaceAll("countRefundsToday", "countRefundsSent");
    write("src/service.ts", renamed);
    commit("rename");
    // The file hash matches for the first record, whose record is bound; the
    // second keeps its old title and has no coordinates of its own.
    bind(
      [{ id: "SYM-service-check-limit", title: "assertWithinRefundQuota" }],
      "src/service.ts",
      renamed,
    );

    expect(moveRenamedSymbolLinks(manifest, root).map((row) => row.to)).toEqual(
      ["countRefundsSent"],
    );
  });

  test("a rename is found when a bound record's title was changed after the coordinates were written", () => {
    const renamed = SERVICE.replaceAll("countRefundsToday", "countRefundsSent");
    write("src/service.ts", renamed);
    commit("rename");
    bind(
      [
        { id: "SYM-service-check-limit", title: "assertWithinRefundQuota" },
        { id: "SYM-service-count", title: "countRefundsSent" },
      ],
      "src/service.ts",
      renamed,
    );

    expect(existsSync(path.join(root, ".kb/symbol-coordinates.yaml"))).toBe(
      true,
    );
    expect(moveRenamedSymbolLinks(manifest, root).map((row) => row.to)).toEqual(
      ["countRefundsSent"],
    );
  });

  test("an unreadable coordinates file does not hide a rename", () => {
    write(".kb/symbol-coordinates.yaml", "coordinates: [unclosed");
    write(
      "src/service.ts",
      SERVICE.replaceAll("countRefundsToday", "countRefundsSent"),
    );
    commit("rename");

    expect(moveRenamedSymbolLinks(manifest, root)).toHaveLength(1);
  });

  test("a manifest with a YAML error or without symbols moves nothing", () => {
    write(".kb/symbols-broken.yaml", `${MANIFEST}  - [broken\n`);
    write(".kb/symbols-bad-root.yaml", "symbols: [\n");
    write(".kb/symbols-scalar.yaml", "symbols: text\nother: [\n");
    write(".kb/symbols-mixed.yaml", "symbols:\n  - plain\n  - [broken\n");
    write(".kb/symbols.yaml", "other: 1\n");

    for (const name of ["symbols-scalar", "symbols-mixed"])
      expect(
        moveRenamedSymbolLinks(path.join(root, `.kb/${name}.yaml`), root),
      ).toEqual([]);
    expect(moveRenamedSymbolLinks(manifest, root)).toEqual([]);
    expect(
      moveRenamedSymbolLinks(path.join(root, ".kb/symbols-broken.yaml"), root),
    ).toEqual([]);
    expect(
      moveRenamedSymbolLinks(
        path.join(root, ".kb/symbols-bad-root.yaml"),
        root,
      ),
    ).toEqual([]);
  });
});
