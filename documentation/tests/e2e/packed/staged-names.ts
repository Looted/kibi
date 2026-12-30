import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  type Tarballs,
  createInventoriedRequirement,
  createSandbox,
  kibi,
  languagePackSpecs,
  run,
  stageSourceFile,
} from "./helpers.js";

const COMMAND_TIMEOUT_MS = 120_000;

export interface StagedFixture {
  readonly path: string;
  readonly source: string;
  readonly names: readonly string[];
}

export async function assertStagedNames(
  tarballs: Tarballs,
  fixtures: readonly StagedFixture[],
  records: readonly string[] = [],
): Promise<string> {
  const sandbox = createSandbox();
  try {
    await sandbox.install(tarballs);
    await sandbox.initGitRepo();
    const commit = (message: string) =>
      run("git", ["commit", "--allow-empty", "-m", message], {
        cwd: sandbox.repoDir,
        env: sandbox.env,
      });
    assert.equal((await commit("initial")).exitCode, 0);
    assert.equal((await kibi(sandbox, ["init"])).exitCode, 0);

    const packagePath = join(sandbox.repoDir, "package.json");
    const packageConfig = {
      name: "cfamily-source-analysis",
      private: true,
      dependencies: { "@getkibi/plugin-treesitter": "*" },
      kibi: {
        plugins: [
          {
            package: "@getkibi/plugin-treesitter",
            capabilities: { "kibi.symbol-extractor.v2": { mode: "augment" } },
          },
        ],
      },
    };
    const writePackage = () =>
      writeFileSync(packagePath, `${JSON.stringify(packageConfig, null, 2)}\n`);
    writePackage();
    const install = await run(
      "npm",
      [
        "install",
        "--prefix",
        sandbox.repoDir,
        "--ignore-scripts",
        "--no-audit",
        "--no-fund",
        "--no-save",
        "--package-lock=false",
        `file:${tarballs["plugin-sdk"]}`,
        `file:${tarballs["plugin-treesitter"]}`,
        ...languagePackSpecs(tarballs),
      ],
      {
        cwd: sandbox.repoDir,
        env: sandbox.env,
        timeoutMs: COMMAND_TIMEOUT_MS,
      },
    );
    assert.equal(install.exitCode, 0, install.stderr);
    const installed = JSON.parse(
      readFileSync(
        join(
          sandbox.repoDir,
          "node_modules/@getkibi/plugin-treesitter/package.json",
        ),
        "utf8",
      ),
    ) as { version: string };
    packageConfig.dependencies["@getkibi/plugin-treesitter"] =
      installed.version;
    writePackage();

    // The staged check judges declaration ownership once requirements exist.
    await createInventoriedRequirement(
      sandbox,
      ".kb/requirements/REQ-native-declarations.md",
      {
        id: "REQ-native-declarations",
        title: "Native declarations have ownership",
        status: "active",
        firmness: "default",
        created_at: "2026-09-26T00:00:00Z",
        updated_at: "2026-09-26T00:00:00Z",
        source: ".kb/requirements/REQ-native-declarations.md",
      },
      "Every changed C, C++, C#, Objective-C and Objective-C++ declaration receives authored requirement ownership.\n\n## Context\n\nFixture requirement of this workflow: it makes the staged check judge who owns each declaration that the fixture files add.",
    );

    mkdirSync(join(sandbox.repoDir, "src"), { recursive: true });
    // The plugin selection is trusted once it is committed.
    stageSourceFile(sandbox, "package.json");
    writeFileSync(join(sandbox.repoDir, ".kb/symbols.yaml"), "symbols: []\n");
    stageSourceFile(sandbox, ".kb/symbols.yaml");
    assert.equal((await kibi(sandbox, ["sync"])).exitCode, 0);
    const selected = await commit("select the analyzer");
    assert.equal(
      selected.exitCode,
      0,
      `${selected.stdout}\n${selected.stderr}`,
    );
    for (const fixture of fixtures) {
      writeFileSync(join(sandbox.repoDir, fixture.path), fixture.source);
      stageSourceFile(sandbox, fixture.path);
    }
    const check = await kibi(
      sandbox,
      ["check", "--staged", "--format", "json"],
      { timeoutMs: COMMAND_TIMEOUT_MS },
    );
    const output = `${check.stdout}\n${check.stderr}`;
    assert.equal(check.exitCode, 1, output);
    // None of them has a symbol record, so the check names each one.
    const { violations } = (
      JSON.parse(check.stdout) as {
        structuredContent: { violations: { file: string; name: string }[] };
      }
    ).structuredContent;
    for (const fixture of fixtures) {
      assert.deepEqual(
        violations
          .filter((violation) => violation.file === fixture.path)
          .map((violation) => violation.name)
          .sort(),
        [...fixture.names].sort(),
        output,
      );
    }
    if (records.length === 0) return "";
    const rows = records.map(
      (title, at) =>
        `  - id: SYM-${at}\n    title: "${title}"\n    sourceFile: ${fixtures[0]?.path}\n    relationships:\n      - type: implements\n        target: REQ-native-declarations\n`,
    );
    const manifest = join(sandbox.repoDir, ".kb/symbols.yaml");
    writeFileSync(manifest, `symbols:\n${rows.join("")}`);
    stageSourceFile(sandbox, ".kb/symbols.yaml");
    const refused = await kibi(sandbox, ["check", "--staged"], {
      timeoutMs: COMMAND_TIMEOUT_MS,
    });
    assert.equal(refused.exitCode, 1, refused.stderr);
    return refused.stdout;
  } finally {
    await sandbox.cleanup();
  }
}
