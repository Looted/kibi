import { afterEach, describe, expect, test } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { invalidateKibiOpencodePackage } from "../src/auto-update.js";
import { parseSymbolsYaml } from "../src/file-entity-links.js";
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

  test("invalidateKibiOpencodePackage preserves shared OpenCode cache bun.lock files", () => {
    const fakeHome = makeTempDir("kibi-oc-home-");
    const cacheDir = path.join(fakeHome, ".cache", "opencode");
    const pkgDir = path.join(cacheDir, "node_modules", "@getkibi", "opencode");
    fs.mkdirSync(pkgDir, { recursive: true });
    fs.writeFileSync(path.join(pkgDir, "package.json"), "{}");
    const lockPath = path.join(cacheDir, "bun.lock");
    fs.writeFileSync(lockPath, "# shared lockfile\n");

    const origXdgCache = process.env.XDG_CACHE_HOME;
    const origXdgConfig = process.env.XDG_CONFIG_HOME;
    process.env.XDG_CACHE_HOME = path.join(fakeHome, ".cache");
    process.env.XDG_CONFIG_HOME = path.join(fakeHome, ".config");
    try {
      const removed = invalidateKibiOpencodePackage();
      expect(removed).toBe(true);
      expect(fs.existsSync(pkgDir)).toBe(false);
      expect(fs.existsSync(lockPath)).toBe(true);
    } finally {
      if (origXdgCache === undefined) delete process.env.XDG_CACHE_HOME;
      else process.env.XDG_CACHE_HOME = origXdgCache;
      if (origXdgConfig === undefined) delete process.env.XDG_CONFIG_HOME;
      else process.env.XDG_CONFIG_HOME = origXdgConfig;
    }
  });
});
