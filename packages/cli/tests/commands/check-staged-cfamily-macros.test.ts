import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import * as fs from "node:fs";
import { createRequire } from "node:module";
import * as os from "node:os";
import * as path from "node:path";
// executable_for TEST-source-analysis-v2-contract
import { APPROVED_SOURCE_ANALYZERS } from "../../src/plugins/approved-source-analyzers.js";
import { execSync, spawnSync } from "../helpers/isolated-env.js";

const kibiBin = path.resolve(__dirname, "../../src/cli.ts");
const packages = path.resolve(__dirname, "../../..");
const PLUGIN = "@getkibi/plugin-treesitter";
const FILE = "macro.cpp";
const PLACE = "DECLARE_THING(a b) int counter;\n";
const SOURCE = [
  "namespace n {",
  "int plain(int a) { return a; }",
  "DECLARE_THING(a b) int counter;",
  "struct S {",
  "  int kept() const { return 0; }",
  "};",
  "int other() { return 1; }",
  "class T {",
  " public:",
  "  int held() const { return 0; }",
  " private:",
  "  void add(int n) GPR_NOINLINE {",
  "    total += n;",
  "    total += 1;",
  "  }",
  "  int total = 0;",
  "};",
  "}",
  "",
].join("\n");

const movedDown = SOURCE.replace(PLACE, "").replace(
  "int other",
  `${PLACE}int other`,
);

function pluginProject(root: string): void {
  const plugin = path.join(packages, "plugin-treesitter");
  const approval = APPROVED_SOURCE_ANALYZERS.find(
    (entry) => entry.packageName === PLUGIN,
  );
  if (!approval) throw new Error("Missing qualified Tree-sitter approval");
  for (const file of Object.keys(approval.files)) {
    const installed = path.join(root, "node_modules", PLUGIN, file);
    fs.mkdirSync(path.dirname(installed), { recursive: true });
    fs.copyFileSync(path.join(plugin, file), installed);
  }
  const runtime = createRequire(path.join(plugin, "package.json"));
  fs.symlinkSync(
    path.dirname(runtime.resolve("web-tree-sitter")),
    path.join(root, "node_modules/web-tree-sitter"),
    "dir",
  );
  fs.mkdirSync(path.join(root, "node_modules/@getkibi"), { recursive: true });
  for (const pack of ["lang-cpp", "lang-objc", "lang-objcpp"])
    fs.symlinkSync(
      path.join(packages, pack),
      path.join(root, "node_modules/@getkibi", pack),
      "dir",
    );
  fs.writeFileSync(
    path.join(root, "package.json"),
    JSON.stringify({
      name: "branches",
      version: "1.0.0",
      private: true,
      devDependencies: { [PLUGIN]: approval.version },
      kibi: {
        plugins: [
          {
            package: PLUGIN,
            capabilities: { "kibi.symbol-extractor.v2": { mode: "augment" } },
          },
        ],
      },
    }),
  );
  fs.writeFileSync(path.join(root, ".gitignore"), "node_modules/\n");
}

describe("kibi check --staged around a macro Kibi cannot read", () => {
  let root: string;
  const git = (command: string) =>
    execSync(`git ${command}`, { cwd: root, stdio: "pipe" });
  const check = (content: string) => {
    fs.writeFileSync(path.join(root, FILE), content);
    git(`add ${FILE}`);
    const run = spawnSync("bun", [kibiBin, "check", "--staged"], {
      cwd: root,
      encoding: "utf8",
    });
    return { status: run.status, output: `${run.stdout}${run.stderr}` };
  };

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), "kibi-staged-macros-"));
    git("init -b main");
    git('config user.email "test@example.com"');
    git('config user.name "Test User"');
    pluginProject(root);
    execSync(`KB_PATH=.kb/branches/main bun ${kibiBin} init`, {
      cwd: root,
      stdio: "pipe",
    });
    // The fixture has no installed Kibi for the hooks `init` writes to run.
    fs.rmSync(path.join(root, ".git/hooks"), { recursive: true, force: true });
    fs.writeFileSync(path.join(root, FILE), SOURCE);
    const record = (file: string, content: string) => {
      fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
      fs.writeFileSync(path.join(root, file), content);
    };
    record(
      ".kb/requirements/REQ-m.md",
      "---\nid: REQ-m\ntitle: REQ-m\nstatus: open\nfirmness: default\nsemantic_text: REQ-m holds.\n---\n\nREQ-m holds.\n",
    );
    record(
      ".kb/tests/TEST-m.md",
      "---\nid: TEST-m\ntitle: TEST-m\nstatus: passing\nlinks:\n  - type: validates\n    target: REQ-m\n---\n\nCovers m.\n",
    );
    record(
      ".kb/symbols.yaml",
      [
        "symbols:",
        ...[
          "n.plain(int)",
          "struct.n.S",
          "n.S.kept() const",
          "n.other()",
          "n.T",
          "n.T.held() const",
        ].flatMap((title, index) => [
          `  - id: SYM-m${index}`,
          `    title: "${title}"`,
          `    sourceFile: ${FILE}`,
          "    relationships:",
          "      - type: implements",
          "        target: REQ-m",
          "      - type: covered_by",
          "        target: TEST-m",
        ]),
        "",
      ].join("\n"),
    );
    git("add -A");
    git('commit -m "base"');
  });

  afterEach(() => {
    fs.rmSync(root, { recursive: true, force: true });
  });

  // The places the gate says it blocks, as `lines 2-4` or `line 3`.
  const blocked = (output: string) =>
    [...output.matchAll(/macro\.cpp (lines? [\d-]+): /g)].map(
      (match) => match[1],
    );
  const passes = (content: string) => {
    const run = check(content);
    expect(run.output).not.toContain("cannot read because of a macro");
    expect(run.status, run.output).toBe(0);
  };
  const blocks = (content: string, lines: string[], macro: string) => {
    const run = check(content);
    expect(run.status, run.output).toBe(1);
    expect(run.output).toContain(`Kibi cannot read a macro here (${macro})`);
    expect(blocked(run.output)).toEqual(lines);
    return run.output;
  };

  test("blocks an Objective-C change only at the place of the macro", () => {
    const source = [
      "@implementation Module",
      "RCT_EXPORT_METHOD(add:(NSString *)name)",
      "{",
      "  run(name);",
      "}",
      "- (void)first { run(1); }",
      "RCT_EXPORT_METHOD(go)",
      "{",
      "  run(9);",
      "}",
      "@end",
      "",
    ].join("\n");
    fs.writeFileSync(path.join(root, "Module.m"), source);
    fs.appendFileSync(
      path.join(root, ".kb/symbols.yaml"),
      ["Module.first"]
        .flatMap((title, index) => [
          `  - id: SYM-o${index}`,
          `    title: "${title}"`,
          "    sourceFile: Module.m",
          "    relationships:",
          "      - type: implements",
          "        target: REQ-m",
          "      - type: covered_by",
          "        target: TEST-m",
          "",
        ])
        .join("\n"),
    );
    git("add -A");
    git('commit -m "module"');
    const staged = (content: string) => {
      fs.writeFileSync(path.join(root, "Module.m"), content);
      git("add Module.m");
      const run = spawnSync("bun", [kibiBin, "check", "--staged"], {
        cwd: root,
        encoding: "utf8",
      });
      return { status: run.status, output: `${run.stdout}${run.stderr}` };
    };
    const beside = staged(source.replace("run(1)", "run(2)"));
    expect(beside.output).not.toContain("cannot read because of a macro");
    expect(beside.status, beside.output).toBe(0);
    const inside = staged(source.replace("run(name)", "stop(name)"));
    expect(inside.status, inside.output).toBe(1);
    expect(inside.output).toContain(
      "Kibi cannot read a macro here (RCT_EXPORT_METHOD)",
    );
    expect(inside.output).toContain("Module.m lines 2-5: ");
    const bare = staged(source.replace("run(9)", "run(8)"));
    expect(bare.output).toContain("Module.m lines 7-10: ");
  }, 120_000);

  test("judges an Objective-C++ macro body as a listed function", () => {
    const source = "@class Module;\nTEST(Suite, Name)\n{\n  run(9);\n}\n";
    fs.writeFileSync(path.join(root, "Module.mm"), source);
    git("add -A");
    git('commit -m "module"');
    fs.writeFileSync(
      path.join(root, "Module.mm"),
      source.replace("run(9)", "run(8)"),
    );
    git("add Module.mm");
    const run = spawnSync("bun", [kibiBin, "check", "--staged"], {
      cwd: root,
      encoding: "utf8",
    });
    const output = `${run.stdout}${run.stderr}`;
    expect(run.status, output).toBe(1);
    expect(output).toContain("TEST(Suite,Name)");
    expect(output).not.toContain("cannot read because of a macro");
  }, 120_000);

  test("judges a function under a macro on its own line as any function", () => {
    const source = [
      "class Store FINAL {",
      " public:",
      "  int size() const {",
      "    return 1;",
      "  }",
      "};",
      "LIB_API",
      "int exported(int a) {",
      "  return a;",
      "}",
      "",
    ].join("\n");
    fs.writeFileSync(path.join(root, "lib.cpp"), source);
    fs.appendFileSync(
      path.join(root, ".kb/symbols.yaml"),
      ["Store", "Store.size() const", "exported(int)"]
        .flatMap((title, index) => [
          `  - id: SYM-l${index}`,
          `    title: "${title}"`,
          "    sourceFile: lib.cpp",
          // The class is linked beside its method.
          ...(title === "Store"
            ? ["    granularity_reason: module-level-behavior"]
            : []),
          "    relationships:",
          "      - type: implements",
          "        target: REQ-m",
          "      - type: covered_by",
          "        target: TEST-m",
          "",
        ])
        .join("\n"),
    );
    git("add -A");
    git('commit -m "library"');
    const staged = (content: string) => {
      fs.writeFileSync(path.join(root, "lib.cpp"), content);
      git("add lib.cpp");
      const run = spawnSync("bun", [kibiBin, "check", "--staged"], {
        cwd: root,
        encoding: "utf8",
      });
      return { status: run.status, output: `${run.stdout}${run.stderr}` };
    };
    for (const edited of [
      source.replace("return 1", "return 2"),
      source.replace("return a", "return a + 1"),
    ]) {
      const body = staged(edited);
      expect(body.output).not.toContain("cannot read because of a macro");
      expect(body.status, body.output).toBe(0);
    }
    const macro = staged(source.replace("LIB_API", "OTHER_API"));
    expect(macro.status, macro.output).toBe(1);
    expect(macro.output).toContain("Kibi cannot read a macro here (OTHER_API)");
    expect(macro.output).toContain("lib.cpp line 7: ");
  }, 120_000);

  test("judges an edit elsewhere in the file as in any file", () => {
    passes(SOURCE.replace("return 1", "return 2"));
  }, 120_000);

  test("blocks an edit of the place, outside every declaration", () => {
    const output = blocks(
      SOURCE.replace("int counter;", "long counter;"),
      ["line 3"],
      "DECLARE_THING",
    );
    expect(output).toContain("write them so that Kibi can read them");
    expect(output).toContain(".kibi/impact-policy.json");
    expect(output).toMatch(
      /"providerFingerprint":"sha256:[0-9a-f]{64}","diagnosticCode":"TREESITTER_MACRO_UNREAD"/,
    );
  }, 120_000);

  test("blocks an edit, a removal and an addition inside a declaration", () => {
    const place = ["lines 11-15"];
    blocks(SOURCE.replace("total += 1", "total += 2"), place, "GPR_NOINLINE");
    // Without one of its lines the place is a line shorter.
    blocks(
      SOURCE.replace("    total += 1;\n", ""),
      ["lines 11-14"],
      "GPR_NOINLINE",
    );
    blocks(
      SOURCE.replace("    total += 1;\n", "    total += 1;\n    total += 3;\n"),
      ["lines 11-16"],
      "GPR_NOINLINE",
    );
  }, 120_000);

  test("names only the place of a new unreadable macro", () => {
    blocks(
      SOURCE.replace("int other", "MAKE_MORE(c d) int more;\nint other"),
      ["line 7"],
      "MAKE_MORE",
    );
    // A copy of a place is a new one, though its lines stand already.
    blocks(
      SOURCE.replace("int other", "DECLARE_THING(a b) int counter;\nint other"),
      ["line 7"],
      "DECLARE_THING",
    );
  }, 120_000);

  // A macro call that makes a name, committed before the change.
  const committed = () => {
    const content = `${SOURCE}struct P { MAKE_PARSER(float, parse_float); };\n`;
    check(content);
    git('commit -qm "call"');
    return content;
  };

  test("judges an edit beside a name left out as a macro call as in any file", () => {
    passes(committed().replace("return 1", "return 2"));
  }, 120_000);

  test("reports a name left out as a macro call, and blocks a change there", () => {
    const run = check(committed().replace("(float,", "(int,"));
    expect(run.status, run.output).toBe(1);
    expect(run.output).toContain(
      "A macro call stands where a name does here (MAKE_PARSER)",
    );
    expect(blocked(run.output)).toHaveLength(1);
  }, 120_000);

  // Leaving the macro of this class out would move the alias into the class,
  // from where the file as written has it.
  test("refuses the whole file where leaving a part out would move a name", () => {
    const run = check(
      [
        "namespace grpc_core {",
        "class TlsDomain final",
        "    : public InstrumentDomain<TlsDomain> {",
        '  GRPC_INSTRUMENT_DOMAIN_LABELS("grpc.tls.handshake.result",',
        '                                "grpc.tls.handshake.resumed");',
        "  using Backend = LowContentionBackend;",
        "};",
        "}  // namespace grpc_core",
        "",
      ].join("\n"),
    );
    expect(run.status, run.output).toBe(1);
    expect(run.output).toContain("Source analysis partial for macro.cpp");
    expect(blocked(run.output)).toEqual([]);
  }, 120_000);

  test("says nothing of a place that a change only moves", () => {
    // Lines added above it, and the place itself put lower down.
    passes(SOURCE.replace("namespace n {", "namespace n {\n// one\n// two"));
    passes(movedDown);
  }, 120_000);

  test("judges a pair of macros by its own two lines", () => {
    const other = "int other() { return 1; }";
    const paired = SOURCE.replace(other, `LIB_BEGIN\n${other}\nLIB_END`);
    fs.writeFileSync(path.join(root, FILE), paired);
    git(`add ${FILE}`);
    git('commit -qm "pair"');
    passes(paired.replace("return 1", "return 2"));
    passes(paired.replace("LIB_BEGIN\n", "LIB_BEGIN\n// between\n"));
    const opener = paired.replace("LIB_BEGIN", "LIB_BEGIN(x)");
    blocks(opener, ["line 7"], "LIB_BEGIN");
    blocks(paired.replace("LIB_END", "LIB_END(x)"), ["line 9"], "LIB_END");
  }, 120_000);

  test("lets an authored impact review of the place through", () => {
    const edited = SOURCE.replace("total += 1", "total += 2");
    const told = blocks(edited, ["lines 11-15"], "GPR_NOINLINE");
    // What the refusal prints is what the policy needs.
    const allowed = [...told.matchAll(/^\s*(\{"providerId".*\})$/gm)].map(
      (match) => ({
        ...JSON.parse(match[1] as string),
        limitationClass: "macro",
      }),
    );
    git("reset -q --hard");
    fs.mkdirSync(path.join(root, ".kibi"), { recursive: true });
    fs.writeFileSync(
      path.join(root, ".kibi/impact-policy.json"),
      JSON.stringify({
        contractVersion: "kibi.impact-policy.v1",
        id: "macros",
        version: "1",
        allowUnsupportedReview: false,
        allowedPartial: allowed,
        notApplicablePaths: [],
      }),
    );
    git("add -f .kibi/impact-policy.json");
    git('commit -qm "policy"');
    const unreviewed = check(edited);
    expect(unreviewed.status, unreviewed.output).toBe(1);
    expect(blocked(unreviewed.output)).toEqual(["lines 11-15"]);

    const route = (name: string, input: unknown) => {
      const run = spawnSync("bun", [kibiBin, name, "--input", "-"], {
        cwd: root,
        encoding: "utf8",
        input: JSON.stringify(input),
      });
      return JSON.parse(run.stdout).data;
    };
    const scope = { kind: "staged" };
    // Under a policy the review also asks about a place that only moved, and
    // not about one that stands below new lines.
    const asked = (content: string) => {
      check(content);
      return route("prepare-impact-review", { scope })
        .residualReviewObligations.flatMap(
          ({ ranges }: { ranges: { startLine: number }[] }) => ranges,
        )
        .map((range: { startLine: number }) => range.startLine);
    };
    expect(asked(movedDown)).toEqual([6]);
    expect(
      asked(SOURCE.replace("namespace n {", "namespace n {\n// one")),
    ).toEqual([]);
    check(edited);
    const prepared = route("prepare-impact-review", { scope });
    const [obligation] = prepared.residualReviewObligations;
    route("author-impact-review", {
      scope,
      scopeFingerprint: prepared.recordHeaders.scope.fingerprint,
      reviewer: { id: "author" },
      files: [
        {
          path: FILE,
          decision: {
            kind: "impact",
            requirementIds: ["REQ-m"],
            knowledge: { state: "still_current", rationale: "REQ-m holds." },
          },
          analysisReviews: [
            {
              kind: "partial_review",
              side: "after",
              limitationClass: "macro",
              ranges: obligation.ranges,
              rationale: "The method adds one more; nothing is declared.",
            },
          ],
        },
      ],
    });
    git("add -f .kibi/impact-review.json");
    const reviewed = check(edited);
    expect(reviewed.status, reviewed.output).toBe(0);
  }, 300_000);
});
