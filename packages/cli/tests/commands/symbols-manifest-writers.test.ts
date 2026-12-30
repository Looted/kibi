import { afterEach, describe, expect, test } from "bun:test";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import {
  SYMBOLS_MANIFEST_COMMENT_BLOCK,
  symbolsManifestDrift,
} from "../../src/utils/symbols-manifest-canonical.js";
import {
  createGitWorkspace,
  git,
  removeTempDir,
} from "../helpers/in-process-workspace.js";
import { isolatedCliSandboxEnv, spawnSync } from "../helpers/isolated-env.js";

const roots: string[] = [];
const BIN = path.resolve(import.meta.dir, "../../bin/kibi");

afterEach(() => {
  for (const root of roots.splice(0)) removeTempDir(root);
});

function kibi(cwd: string, args: string[], input?: string) {
  const result = spawnSync("bun", [BIN, ...args], {
    cwd,
    encoding: "utf8",
    env: isolatedCliSandboxEnv(),
    ...(input === undefined ? {} : { input }),
  });
  return {
    status: result.status,
    text: `${result.stdout}\n${result.stderr}`,
  };
}

describe("writers of the symbols manifest", () => {
  test("kibi upsert leaves a manifest the generated check accepts", () => {
    const root = createGitWorkspace("main");
    roots.push(root);
    expect(kibi(root, ["init"]).status).toBe(0);
    mkdirSync(path.join(root, "src"), { recursive: true });
    writeFileSync(path.join(root, "src", "a.ts"), "export function a() {}\n");
    git(root, "add -A");
    // A title that needs quotes: the writers used to double-quote it, which
    // is not the layout CI compares against.
    const upsert = kibi(
      root,
      ["upsert", "--input", "-"],
      JSON.stringify({
        type: "symbol",
        id: "SYM-a",
        properties: {
          title: "a",
          status: "active",
          sourceFile: "src/a.ts",
          owner: "team: core",
        },
      }),
    );
    expect(upsert.text).toContain('"status":"success"');
    const written = readFileSync(
      path.join(root, ".kb", "symbols.yaml"),
      "utf8",
    );
    expect(written).toContain("owner: 'team: core'");
    git(root, "add -A");
    expect(kibi(root, ["check-generated", "--staged"]).text).toContain(
      "staged generated manifests are current",
    );
  }, 120_000);

  test("kibi merge-driver writes a merged record in canonical form", () => {
    const root = createGitWorkspace("main");
    roots.push(root);
    const version = (fields: string) =>
      `${SYMBOLS_MANIFEST_COMMENT_BLOCK}symbols:\n  - id: SYM-a\n    title: a\n${fields}`;
    const files = {
      base: version(""),
      ours: version("    owner: 'team: core'\n"),
      theirs: version("    priority: must\n"),
    };
    for (const [name, content] of Object.entries(files))
      writeFileSync(path.join(root, name), content);
    expect(kibi(root, ["merge-driver", "base", "ours", "theirs"]).status).toBe(
      0,
    );
    const merged = readFileSync(path.join(root, "ours"), "utf8");
    expect(merged).toBe(
      version("    owner: 'team: core'\n    priority: must\n"),
    );
    expect(symbolsManifestDrift(merged)).toBe(false);
  }, 120_000);
});
