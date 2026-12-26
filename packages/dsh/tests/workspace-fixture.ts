import { afterEach } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const tempDirs: string[] = [];

export function makeTempDir(prefix: string): string {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), prefix)));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) fs.rmSync(dir, { recursive: true, force: true });
  }
});

export function write(root: string, file: string, lines: string[]): void {
  fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  fs.writeFileSync(path.join(root, file), `${lines.join("\n")}\n`);
}

/** A Kibi workspace whose `roundTotal` implements a firm requirement. */
export function createKibiWorkspace(
  options: { mcp?: boolean; schemaVersion?: number } = {},
): string {
  const root = makeTempDir("kibi-dsh-ws-");
  fs.mkdirSync(path.join(root, ".git", "hooks"), { recursive: true });
  write(root, ".kb/manifest.json", [
    JSON.stringify({ schemaVersion: options.schemaVersion ?? 19 }),
  ]);
  write(root, ".kb/requirements/REQ-checkout-rounding.md", [
    "---",
    "id: REQ-checkout-rounding",
    "type: req",
    "title: Checkout totals round half-up to two decimals",
    "status: open",
    "firmness: firm",
    "origin:",
    "  kind: user",
    "  ref: User stated rounding rule",
    "---",
    "",
    "Checkout totals must round half-up to two decimal places.",
    "",
    "## Why",
    "Accounting requires consistent cent rounding.",
  ]);
  write(root, "src/checkout.ts", [
    "export function roundTotal(amount: number): number {",
    "  return Math.round(amount * 100) / 100;",
    "}",
  ]);
  write(root, "src/unowned.ts", ["export const version = 1;"]);
  write(root, ".kb/symbols.yaml", [
    "symbols:",
    "  - id: SYM-checkout-roundTotal",
    "    title: roundTotal",
    "    sourceFile: src/checkout.ts",
    "    status: active",
    "    relationships:",
    "      - type: implements",
    "        target: REQ-checkout-rounding",
  ]);
  write(root, ".kb/symbol-coordinates.yaml", [
    "version: 1",
    "coordinates:",
    "  SYM-checkout-roundTotal:",
    "    sourceFile: src/checkout.ts",
    "    sourceLine: 1",
    "    sourceEndLine: 3",
  ]);
  if (options.mcp) {
    write(root, "node_modules/@getkibi/mcp/package.json", [
      JSON.stringify({ name: "@getkibi/mcp", bin: { "kibi-mcp": "mcp.js" } }),
    ]);
    write(root, "node_modules/@getkibi/mcp/mcp.js", [""]);
  }
  return root;
}
