import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import * as path from "node:path";
import {
  describeMovedSymbolLinks,
  moveRenamedSymbolLinks,
} from "../../../src/commands/sync/symbol-renames.js";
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
