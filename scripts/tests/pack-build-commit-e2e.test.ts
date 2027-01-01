import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { packCatalogPackages } from "../pack-packages";
import { dirsForSlice } from "../package-catalog";

// Real Git, real npm pack and the built agent-core: the packed package names
// the commit it was packed from on the events it sends, and nothing else does.

const AGENT_CORE = path.resolve(import.meta.dir, "../../packages/agent-core");
const SLICE = "default-install";

let root: string;
let repo: string;
let packs: string;
let commit: string;

function git(cwd: string, ...args: string[]): string {
  const result = spawnSync(
    "git",
    ["-c", "user.email=dev@example.invalid", "-c", "user.name=dev", ...args],
    { cwd, encoding: "utf8" },
  );
  if (result.status !== 0) throw new Error(result.stderr);
  return result.stdout.trim();
}

function repository(cwd: string): string {
  mkdirSync(cwd, { recursive: true });
  git(cwd, "init", "-q", "-b", "main");
  git(cwd, "commit", "-q", "--allow-empty", "-m", path.basename(cwd));
  return git(cwd, "rev-parse", "HEAD");
}

/** Unpacks the tarball of a packed package and returns its root. */
function unpacked(prefix: string): string {
  const tarball = readdirSync(packs).find((file) => file.startsWith(prefix));
  if (tarball === undefined) throw new Error(`no tarball for ${prefix}`);
  const into = mkdtempSync(path.join(root, "installed-"));
  const result = spawnSync("tar", [
    "-xzf",
    path.join(packs, tarball),
    "-C",
    into,
  ]);
  if (result.status !== 0) throw new Error(`tar failed for ${tarball}`);
  return path.join(into, "package");
}

/** The build_commit of the event an installed agent-core sends. */
function sentBuildCommit(installed: string, workspace: string): unknown {
  const module = pathToFileURL(
    path.join(installed, "dist", "usage-telemetry.js"),
  ).href;
  const script = `
    const telemetry = await import(${JSON.stringify(module)});
    telemetry.recordOperationTelemetry(
      { packageName: "kibi-mcp", packageVersion: "1.2.3", host: "none" },
      { interface: "cli", operation: "status", status: "success", durationMs: 1 },
    );
    const events = [];
    await telemetry.flushTelemetry({
      force: true,
      fetchImpl: async (url, init) => {
        events.push(...JSON.parse(init.body).batch);
        return new Response("{}", { status: 200 });
      },
    });
    console.log(JSON.stringify(events.find((e) => e.event === "kibi_operation").properties.build_commit));
  `;
  const result = spawnSync("node", ["--input-type=module", "-e", script], {
    cwd: workspace,
    encoding: "utf8",
    env: {
      PATH: process.env.PATH ?? "",
      HOME: workspace,
      KIBI_TELEMETRY: "1",
      KIBI_TELEMETRY_DIR: mkdtempSync(path.join(root, "state-")),
    },
  });
  if (result.status !== 0) throw new Error(result.stderr);
  return JSON.parse(result.stdout);
}

beforeAll(() => {
  root = mkdtempSync(path.join(tmpdir(), "kibi-pack-e2e-"));
  repo = path.join(root, "kibi");
  packs = path.join(root, "packs");
  for (const dir of dirsForSlice(SLICE)) {
    const cwd = path.join(repo, "packages", dir);
    mkdirSync(cwd, { recursive: true });
    if (dir === "agent-core") {
      cpSync(path.join(AGENT_CORE, "dist"), path.join(cwd, "dist"), {
        recursive: true,
      });
    }
    const name = dir === "agent-core" ? "@getkibi/agent-core" : `e2e-${dir}`;
    writeFileSync(
      path.join(cwd, "package.json"),
      JSON.stringify({ name, version: "1.2.3", type: "module" }),
    );
  }
  commit = repository(repo);
  packCatalogPackages({ slice: SLICE, repoRoot: repo, destination: packs });
}, 60_000);

afterAll(() => {
  rmSync(root, { recursive: true, force: true });
});

describe("the build commit of a packed Kibi (end to end)", () => {
  test("is the packing commit on a sent event, whatever the workspace holds", () => {
    const workspace = path.join(root, "workspace");
    const other = repository(workspace);
    expect(other).not.toBe(commit);
    expect(sentBuildCommit(unpacked("getkibi-agent-core-"), workspace)).toBe(
      commit,
    );
  }, 60_000);

  test("is null from an unpacked build, even inside a Git workspace", () => {
    const workspace = path.join(root, "unstamped-workspace");
    repository(workspace);
    const installed = path.join(
      workspace,
      "node_modules",
      "@getkibi",
      "agent-core",
    );
    mkdirSync(installed, { recursive: true });
    cpSync(path.join(repo, "packages", "agent-core"), installed, {
      recursive: true,
    });
    expect(
      JSON.parse(readFileSync(path.join(installed, "package.json"), "utf8")),
    ).not.toHaveProperty("kibiBuildCommit");
    expect(sentBuildCommit(installed, workspace)).toBeNull();
  }, 60_000);

  test("is not written into a package that sends no telemetry", () => {
    expect(
      JSON.parse(
        readFileSync(path.join(unpacked("e2e-core-"), "package.json"), "utf8"),
      ),
    ).not.toHaveProperty("kibiBuildCommit");
  });
});
