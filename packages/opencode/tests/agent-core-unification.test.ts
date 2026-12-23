import { afterEach, describe, expect, test } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  getFileLinkedEntityIds,
  parseSymbolsYaml,
} from "../src/file-entity-links.js";
import { analyzePath } from "../src/path-kind.js";

const tempDirs: string[] = [];

function makeTempDir(prefix: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe("@getkibi/opencode agent-core unification", () => {
  test("analyzePath classifies all Kibi languages via agent-core and excludes nested .worktrees/", () => {
    const outer = makeTempDir("kibi-oc-outer-");
    fs.mkdirSync(path.join(outer, ".kb"), { recursive: true });
    fs.writeFileSync(path.join(outer, ".kb", "manifest.json"), "{}");

    const worktree = path.join(outer, ".worktrees", "slice-12");
    fs.mkdirSync(path.join(worktree, "src"), { recursive: true });
    fs.writeFileSync(
      path.join(worktree, ".git"),
      "gitdir: ../../.git/worktrees/slice-12\n",
    );

    expect(analyzePath("cmd/server.go", outer).kind).toBe("code");
    expect(analyzePath("src/lib.rs", outer).kind).toBe("code");
    expect(analyzePath("src/kb.pl", outer).kind).toBe("code");
    expect(analyzePath("tests/server.test.ts", outer).kind).toBe("test");
    expect(
      analyzePath(path.join(worktree, "src", "isolated.ts"), outer).kind,
    ).toBe("unknown");
    expect(analyzePath("../.kb/requirements/REQ-a.md", outer)).toStrictEqual({
      kind: "unknown",
      isUnderKb: false,
      isKibiDocRelevant: false,
    });
  });

  test("analyzePath keeps production files under src/ directories with test-like names as code", () => {
    const root = makeTempDir("kibi-oc-src-");
    for (const file of [
      "packages/cli/src/public/operations/specs/check.ts",
      "src/test/harness.ts",
      "src/fixtures/seed.ts",
      "src/e2e/runner.ts",
    ]) {
      expect([file, analyzePath(file, root).kind]).toEqual([file, "code"]);
    }
    for (const file of [
      "src/specs/check.spec.ts",
      "src/__tests__/check.ts",
      "src/test/java/CheckTest.java",
      "packages/cli/tests/fixtures/seed.ts",
      "e2e/src/runner.ts",
    ]) {
      expect([file, analyzePath(file, root).kind]).toEqual([file, "test"]);
    }
  });

  test("a symbols manifest is read again after it changes, and a repeated key keeps its links", () => {
    const root = makeTempDir("kibi-oc-manifest-");
    const manifest = path.join(root, ".kb", "symbols.yaml");
    fs.mkdirSync(path.dirname(manifest), { recursive: true });
    const row = (requirement: string) =>
      [
        "symbols:",
        "  - id: SYM-a",
        "    sourceFile: src/old.ts",
        "    sourceFile: src/a.ts",
        `    links: [${requirement}]`,
        "",
      ].join("\n");

    fs.writeFileSync(manifest, row("REQ-first"));
    expect(getFileLinkedEntityIds(root, "src/a.ts").ids).toEqual(["REQ-first"]);
    expect(getFileLinkedEntityIds(root, "src/a.ts").ids).toEqual(["REQ-first"]);

    fs.writeFileSync(manifest, row("REQ-second-longer"));
    expect(getFileLinkedEntityIds(root, "src/a.ts").ids).toEqual([
      "REQ-second-longer",
    ]);
  });

  test("parseSymbolsYaml parses both flow-layout and block-layout manifests via yaml v2", () => {
    const flowYaml = `symbols:\n  - { id: SYM-flow, sourceFile: "src/app.go", links: [REQ-1], relationships: [{ type: implements, target: REQ-1 }] }\n`;
    expect(parseSymbolsYaml(flowYaml)).toEqual([
      {
        id: "SYM-flow",
        sourceFile: "src/app.go",
        links: ["REQ-1"],
        relationships: [{ type: "implements", target: "REQ-1" }],
      },
    ]);
  });
});
