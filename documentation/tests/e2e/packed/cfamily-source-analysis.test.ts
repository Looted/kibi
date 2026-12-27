import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { before, describe, it } from "node:test";
import {
  type Tarballs,
  checkPrologAvailable,
  createInventoriedRequirement,
  createSandbox,
  kibi,
  languagePackSpecs,
  packAll,
  run,
  stageSourceFile,
} from "./helpers.js";

const RUN_NODE_TEST_SUITE =
  typeof (globalThis as { Bun?: unknown }).Bun === "undefined";
const COMMAND_TIMEOUT_MS = 120_000;

/** Declarations an installed analyzer has to report, one file per language. */
const fixtures = [
  {
    path: "src/sample.c",
    source: "union Value { int i; float f; };\ntypedef unsigned long word_t;\n",
    names: ["union.Value", "typedef.word_t"],
  },
  {
    path: "src/sample.cpp",
    // A member declared and defined is one declaration, a specialization is
    // named with its arguments, and an extern template declares nothing.
    source:
      "using Items = int;\nstruct Outer::Inner { int size; };\nvoid Outer::Store::open() {}\nstruct Box { void shut(); };\nvoid Box::shut() {}\ntemplate <> struct Slot<int> {};\ntemplate <class T> concept Small = sizeof(T) < 8;\nFlag::operator int() const { return 0; }\nextern template void* make<long>(void*);\n",
    names: [
      "typedef.Items",
      "struct.Outer.Inner",
      "Outer.Store.open()",
      "struct.Box",
      "Box.shut()",
      "struct.Slot<int>",
      "Small",
      "Flag.operator int() const",
    ],
  },
  {
    path: "src/sample.cs",
    source:
      "enum Colour { Red }\nclass Money {\n  public static Money operator +(Money a, Money b) => a;\n  public event System.Action Changed;\n  public int this[int i] => i;\n}\ndelegate void Handler();\n",
    names: [
      "Colour",
      "Money",
      "Money.operator+(Money,Money)",
      "Money.Changed",
      "Money.this[int]",
      "Handler",
    ],
  },
  {
    // Neither branch parses together with the other; each is read on its own.
    path: "src/branches.c",
    source:
      "#ifdef WIDE\nint widen(void) {\n#else\nint narrow(void) {\n#endif\n  return 0;\n}\n",
    names: ["narrow", "widen"],
  },
  {
    // An explicit instantiation declares nothing of its own, so nothing here
    // is named; read as a declaration it would be a conversion of `Box`.
    path: "src/instantiate.cpp",
    source: "extern template Box<int>::operator const char*() const;\n",
    names: [],
  },
] as const;

async function runCFamilyDeclarationWorkflow(
  tarballs: Tarballs,
): Promise<void> {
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
      "Every changed C, C++ and C# declaration receives authored requirement ownership.\n\n## Context\n\nFixture requirement of this workflow: it makes the staged check judge who owns each declaration that the three fixture files add.",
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
  } finally {
    await sandbox.cleanup();
  }
}

// executable_for TEST-cfamily-declarations-installed
export async function runInstalledCFamilyDeclarations(
  tarballs: Tarballs,
): Promise<void> {
  await runCFamilyDeclarationWorkflow(tarballs);
}

if (RUN_NODE_TEST_SUITE) {
  describe("Packed C family declaration analysis", () => {
    let tarballs: Tarballs;

    before(
      async () => {
        assert.ok(checkPrologAvailable(), "SWI-Prolog is required");
        tarballs = await packAll();
      },
      { timeout: 180_000 },
    );

    it(
      "names the C, C++ and C# declarations that have no symbol record",
      { timeout: 600_000 },
      async () => runInstalledCFamilyDeclarations(tarballs),
    );
  });
}
