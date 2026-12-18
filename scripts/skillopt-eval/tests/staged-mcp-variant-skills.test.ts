import { afterEach, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { runChangedGate } from "../../../packages/cli/src/public/operations/changed-check";
import { createIsolationWorkspace } from "../runtime/isolation-workspace";
import { stageKibiMcpRuntime } from "../runtime/staged-mcp";

const roots: string[] = [];

afterEach(async () => {
  for (const root of roots.splice(0)) {
    await rm(root, { recursive: true, force: true });
  }
});

test("kb_skills in the staged runtime serves the assembled variant body", async () => {
  // Given a cell workspace whose assembled kibi-usage skill differs from the
  // shipped one.
  const artifactRoot = await mkdtemp(join(tmpdir(), "skillopt-staged-skills-"));
  roots.push(artifactRoot);
  const isolation = await createIsolationWorkspace({
    artifactRoot,
    runId: "staged-skills",
    role: "target",
  });
  const marker = "Variant body marker for the staged skills test.";
  const assembled = join(isolation.target, ".agents/skills/kibi-usage");
  await mkdir(assembled, { recursive: true });
  await writeFile(
    join(assembled, "SKILL.md"),
    `---\nname: kibi-usage\n---\n${marker}\n`,
  );

  try {
    // When
    const stagedRoot = resolve(isolation.target, ".runtime/kibi-mcp");
    await stageKibiMcpRuntime(isolation, process.cwd(), { stagedRoot });

    // Then the variant replaces the shipped body and other skills stay.
    const skills = resolve(stagedRoot, "dist/skills");
    expect(
      await readFile(join(skills, "kibi-usage/SKILL.md"), "utf8"),
    ).toContain(marker);
    expect(existsSync(join(skills, "kibi-freshness/SKILL.md"))).toBe(true);
  } finally {
    await isolation.cleanup();
  }
}, 120_000);

test("a staged cell finds the Kibi CLI and runs the changed check without kibi on PATH", async () => {
  // Given a staged runtime and a cell PATH that holds no kibi.
  const artifactRoot = await mkdtemp(join(tmpdir(), "skillopt-staged-cli-"));
  roots.push(artifactRoot);
  const isolation = await createIsolationWorkspace({
    artifactRoot,
    runId: "staged-cli",
    role: "target",
  });
  try {
    const stagedRoot = resolve(isolation.target, ".runtime/kibi-mcp");
    const launch = await stageKibiMcpRuntime(isolation, process.cwd(), {
      stagedRoot,
    });
    const bundle = join(stagedRoot, "dist/server.js");
    const requireFromBundle = createRequire(pathToFileURL(bundle));

    // Then the bundle resolves the CLI the way an install does, inside the
    // staged root.
    const bin = requireFromBundle.resolve("@getkibi/cli/bin/kibi");
    expect(bin.startsWith(`${stagedRoot}/`)).toBe(true);

    // And the changed check runs it to a verdict rather than failing to start.
    const git = Bun.spawnSync(["git", "init", "-q"], { cwd: isolation.target });
    expect(git.exitCode).toBe(0);
    await mkdir(join(isolation.target, "src"), { recursive: true });
    await writeFile(
      join(isolation.target, "src/a.ts"),
      "export const a = 1;\n",
    );
    const previousPath = process.env.PATH;
    process.env.PATH = "/usr/bin:/bin";
    try {
      const run = await runChangedGate(isolation.target, ["src/a.ts"], undefined, {
        moduleUrl: pathToFileURL(bundle).href,
        resolve: requireFromBundle.resolve,
        nodePath: launch.command,
      }).catch((error: Error) => error);
      expect(run).not.toBeInstanceOf(Error);
    } finally {
      process.env.PATH = previousPath;
    }
  } finally {
    await isolation.cleanup();
  }
}, 120_000);

test("a staged cell loads the search hints model from the staged plugin package", async () => {
  // Given a staged runtime.
  const artifactRoot = await mkdtemp(join(tmpdir(), "skillopt-staged-hints-"));
  roots.push(artifactRoot);
  const isolation = await createIsolationWorkspace({
    artifactRoot,
    runId: "staged-hints",
    role: "target",
  });
  try {
    const stagedRoot = resolve(isolation.target, ".runtime/kibi-mcp");
    await stageKibiMcpRuntime(isolation, process.cwd(), { stagedRoot });
    const bundle = join(stagedRoot, "dist/server.js");

    // Then the plugin is not inlined, so its asset lookup is not relative to
    // the bundle.
    expect(await readFile(bundle, "utf8")).not.toContain(
      "potion-retrieval-32M.int8.bin",
    );

    // And the bundle resolves the plugin inside the staged root, with its
    // model beside it as in a real install.
    const entry = createRequire(pathToFileURL(bundle)).resolve(
      "@getkibi/plugin-search-hints",
    );
    expect(entry.startsWith(`${stagedRoot}/node_modules/`)).toBe(true);
    const plugin = resolve(
      stagedRoot,
      "node_modules/@getkibi/plugin-search-hints",
    );
    expect(
      existsSync(join(plugin, "assets/potion-retrieval-32M.int8.bin")),
    ).toBe(true);

    // And the staged plugin loads the model and embeds text, so a search
    // there ranks by meaning instead of reporting fallbackUsed.
    const staged = (await import(pathToFileURL(entry).href)) as {
      loadStaticModel(): { dims: number; encode(text: string): Float32Array };
    };
    const model = staged.loadStaticModel();
    expect(model.encode("fixture family name logging").length).toBe(model.dims);
  } finally {
    await isolation.cleanup();
  }
}, 120_000);
