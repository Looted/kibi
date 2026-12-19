import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  consolidatePendingSourceReceipts,
  pendingReceiptPath,
  writePendingSourceReceipt,
} from "../../src/operations/mutation/source-authoring.js";

const FILE = ".kb/scenarios/SCEN-1.md";
let root: string;

const directory = () => path.join(root, ".kb", "recovery", "pending-sources");
const names = () => readdirSync(directory()).sort();

function put(name: string, body: unknown): string {
  mkdirSync(directory(), { recursive: true });
  const target = path.join(directory(), name);
  writeFileSync(target, typeof body === "string" ? body : JSON.stringify(body));
  return target;
}

beforeEach(() => {
  root = mkdtempSync(path.join(os.tmpdir(), "kibi-consolidate-receipts-"));
  execFileSync("git", ["init", "-q", "-b", "main", root]);
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

describe("consolidatePendingSourceReceipts", () => {
  test("does nothing without a ledger", () => {
    expect(consolidatePendingSourceReceipts(root)).toBe(0);
  });

  test("leaves a receipt under the name of its path alone", () => {
    writePendingSourceReceipt(root, FILE, "a".repeat(64));
    expect(consolidatePendingSourceReceipts(root)).toBe(0);
    expect(names()).toEqual([path.basename(pendingReceiptPath(root, FILE))]);
  });

  test("drops a stray receipt when the receipt every writer updates exists", () => {
    writePendingSourceReceipt(root, FILE, "b".repeat(64));
    put("stray.json", { version: 1, path: FILE, afterHash: "a".repeat(64) });

    expect(consolidatePendingSourceReceipts(root)).toBe(1);

    expect(names()).toEqual([path.basename(pendingReceiptPath(root, FILE))]);
    expect(
      JSON.parse(readFileSync(pendingReceiptPath(root, FILE), "utf8"))
        .afterHash,
    ).toBe("b".repeat(64));
  });

  test("gives a stray receipt the name of its path when it has no twin", () => {
    put("stray.json", {
      version: 1,
      path: FILE.replaceAll("/", "\\"),
      afterHash: "a".repeat(64),
      branch: "main",
    });

    expect(consolidatePendingSourceReceipts(root)).toBe(1);

    expect(names()).toEqual([path.basename(pendingReceiptPath(root, FILE))]);
    expect(
      JSON.parse(readFileSync(pendingReceiptPath(root, FILE), "utf8")),
    ).toMatchObject({ afterHash: "a".repeat(64), branch: "main" });
  });

  test("folds several strays of one path into one receipt", () => {
    put("a.json", { path: FILE, afterHash: "a".repeat(64) });
    put("b.json", { path: FILE, afterHash: "b".repeat(64) });
    expect(consolidatePendingSourceReceipts(root)).toBe(2);
    expect(names()).toEqual([path.basename(pendingReceiptPath(root, FILE))]);
  });

  test("a dry run counts the strays and changes nothing", () => {
    put("stray.json", { path: FILE, afterHash: "a".repeat(64) });
    expect(consolidatePendingSourceReceipts(root, true)).toBe(1);
    expect(names()).toEqual(["stray.json"]);
    expect(existsSync(pendingReceiptPath(root, FILE))).toBe(false);
  });

  test("leaves what it cannot read or place for recovery diagnostics", () => {
    put("broken.json", "{not json");
    put("pathless.json", { afterHash: "a".repeat(64) });
    put("numeric.json", { path: 5 });
    put("notes.txt", "keep");
    put("notes.json.bak", { path: FILE, afterHash: "a".repeat(64) });
    expect(consolidatePendingSourceReceipts(root)).toBe(0);
    expect(names()).toEqual([
      "broken.json",
      "notes.json.bak",
      "notes.txt",
      "numeric.json",
      "pathless.json",
    ]);
  });

  test("folds the strays in name order, so the first one takes the name", () => {
    const hashes = "abcdef".split("");
    for (const h of hashes)
      put(`${h}.json`, { path: FILE, afterHash: h.repeat(64) });

    expect(consolidatePendingSourceReceipts(root)).toBe(6);

    expect(
      JSON.parse(readFileSync(pendingReceiptPath(root, FILE), "utf8"))
        .afterHash,
    ).toBe("a".repeat(64));
  });
});
