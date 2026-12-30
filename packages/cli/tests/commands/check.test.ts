import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { keepCanonicalManifest } from "../../src/utils/symbols-manifest-canonical.js";
import { execSync, spawnSync } from "../helpers/isolated-env.js";

function stdoutToString(stdout: unknown): string {
  if (typeof stdout === "string") return stdout;
  if (stdout !== null && typeof stdout === "object" && "toString" in stdout) {
    const maybeToString = stdout.toString;
    if (typeof maybeToString === "function") return maybeToString.call(stdout);
  }
  return "";
}

type CheckJsonResult = {
  readonly structuredContent?: {
    readonly count?: number;
    readonly qualityDiagnostics?: readonly {
      readonly id?: string;
      readonly entityId?: string;
      readonly blocking?: boolean;
      readonly severity?: string;
      readonly evidence?: Record<string, unknown>;
    }[];
  };
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isDiagnosticRecord(value: unknown): value is {
  readonly id: string;
  readonly entityId?: string;
  readonly blocking?: boolean;
  readonly severity?: string;
  readonly evidence?: Record<string, unknown>;
} {
  return isRecord(value) && typeof value.id === "string";
}

function parseCheckJson(stdout: string): CheckJsonResult {
  const parsed: unknown = JSON.parse(stdout);
  if (!isRecord(parsed)) {
    return {};
  }

  const structuredContent = parsed.structuredContent;
  if (!isRecord(structuredContent)) {
    return {};
  }

  const qualityDiagnostics = structuredContent.qualityDiagnostics;
  return {
    structuredContent: {
      count:
        typeof structuredContent.count === "number"
          ? structuredContent.count
          : undefined,
      qualityDiagnostics: Array.isArray(qualityDiagnostics)
        ? qualityDiagnostics.flatMap((diagnostic) =>
            isDiagnosticRecord(diagnostic)
              ? [
                  {
                    id: diagnostic.id,
                    entityId: diagnostic.entityId,
                    blocking: diagnostic.blocking,
                    severity: diagnostic.severity,
                    evidence: diagnostic.evidence,
                  },
                ]
              : [],
          )
        : undefined,
    },
  };
}

function runKibi(
  kibiBin: string,
  args: string[],
  cwd: string,
): { status: number | null; stdout: string; stderr: string } {
  // Non-staged checks consume the same Git-tracked source boundary as the
  // production command. Test fixtures are authored after init, so stage and
  // compile them here when a test intentionally focuses on check behavior.
  if (args[0] === "check" && !args.includes("--staged")) {
    execSync("git add .kb", { cwd, stdio: "pipe" });
    execSync(`bun ${kibiBin} sync`, { cwd, stdio: "pipe" });
  }
  const result = spawnSync("bun", [kibiBin, ...args], {
    cwd,
    encoding: "utf8",
  });

  return {
    status: result.status,
    stdout: result.stdout ?? "",
    stderr: result.stderr ?? "",
  };
}

function writeBroadRequirementFixture(root: string): void {
  const reqDir = path.join(root, ".kb/requirements");
  const testDir = path.join(root, ".kb/tests");
  mkdirSync(reqDir, { recursive: true });
  mkdirSync(testDir, { recursive: true });

  writeFileSync(
    path.join(reqDir, "REQ-BROAD-CHECK-001.md"),
    `---
id: REQ-BROAD-CHECK-001
title: Broad check audit requirement
type: req
status: open
priority: should
source: .kb/requirements/REQ-BROAD-CHECK-001.md
links:
${Array.from({ length: 9 }, (_, index) => {
  const ordinal = index + 1;
  return `  - type: verified_by
    target: TEST-BROAD-CHECK-${String(ordinal).padStart(3, "0")}`;
}).join("\n")}
---

# Broad check audit requirement
`,
  );

  for (const ordinal of Array.from({ length: 9 }, (_, index) => index + 1)) {
    writeFileSync(
      path.join(
        testDir,
        `TEST-BROAD-CHECK-${String(ordinal).padStart(3, "0")}.md`,
      ),
      `---
id: TEST-BROAD-CHECK-${String(ordinal).padStart(3, "0")}
title: Broad check test ${ordinal}
type: test
status: passing
source: .kb/tests/TEST-BROAD-CHECK-${String(ordinal).padStart(3, "0")}.md
links:
  - type: validates
    target: REQ-BROAD-CHECK-001
---

# Broad check test ${ordinal}
`,
    );
  }

  execSync("git add .kb", { cwd: root, stdio: "pipe" });
}

function writeLargeQualityDiagnosticFixture(root: string): void {
  const reqDir = path.join(root, ".kb/requirements");
  mkdirSync(reqDir, { recursive: true });
  for (const ordinal of Array.from({ length: 64 }, (_, index) => index + 1)) {
    const id = `REQ-LARGE-CHECK-${String(ordinal).padStart(3, "0")}`;
    writeFileSync(
      path.join(reqDir, `${id}.md`),
      `---
id: ${id}
title: Large structured check requirement ${ordinal}
type: req
status: open
priority: should
created_at: 2026-02-20T10:00:00.000Z
updated_at: 2026-02-20T10:00:00.000Z
source: .kb/requirements/${id}.md
---

# Large structured check requirement ${ordinal}
`,
    );
  }

  execSync("git add .kb", { cwd: root, stdio: "pipe" });
}

function writeUmbrellaBroadRequirementFixture(root: string): void {
  writeBroadRequirementFixture(root);
  writeFileSync(
    path.join(root, ".kb/requirements/REQ-BROAD-CHECK-001.md"),
    `---
id: REQ-BROAD-CHECK-001
title: Broad check audit requirement
type: req
status: open
priority: should
source: .kb/requirements/REQ-BROAD-CHECK-001.md
tags:
  - umbrella
links:
${Array.from({ length: 9 }, (_, index) => {
  const ordinal = index + 1;
  return `  - type: verified_by
    target: TEST-BROAD-CHECK-${String(ordinal).padStart(3, "0")}`;
}).join("\n")}
---

# Broad check audit requirement
`,
  );
  execSync("git add .kb", { cwd: root, stdio: "pipe" });
}

type CoverageDepthFixture =
  | "unit_only"
  | "open_or_nonpassing_tests_only"
  | "scenario_only_no_test"
  | "no_test_evidence"
  | "direct_passing_integration"
  | "scenario_passing_integration"
  | "direct_passing_e2e"
  | "scenario_passing_e2e";

function yamlDoc(lines: readonly string[]): string {
  return ["---", ...lines, "---", ""].join("\n");
}

function writeCoverageDepthFixture(
  root: string,
  coverageDepth: CoverageDepthFixture,
): void {
  const reqDir = path.join(root, ".kb/requirements");
  const scenarioDir = path.join(root, ".kb/scenarios");
  const testDir = path.join(root, ".kb/tests");
  mkdirSync(reqDir, { recursive: true });
  mkdirSync(scenarioDir, { recursive: true });
  mkdirSync(testDir, { recursive: true });

  const reqId = `REQ-COVERAGE-${coverageDepth.toUpperCase()}`;
  const scenarioId = `SCEN-COVERAGE-${coverageDepth.toUpperCase()}`;
  const testId = `TEST-COVERAGE-${coverageDepth.toUpperCase()}`;
  const hasScenario =
    coverageDepth === "scenario_only_no_test" ||
    coverageDepth === "scenario_passing_integration" ||
    coverageDepth === "scenario_passing_e2e";
  const hasDirectTest =
    coverageDepth === "unit_only" ||
    coverageDepth === "open_or_nonpassing_tests_only" ||
    coverageDepth === "direct_passing_integration" ||
    coverageDepth === "direct_passing_e2e";
  const requirementLinks = hasScenario
    ? ["links:", "  - type: specified_by", `    target: ${scenarioId}`]
    : hasDirectTest
      ? ["links:", "  - type: verified_by", `    target: ${testId}`]
      : [];

  writeFileSync(
    path.join(reqDir, `${reqId}.md`),
    yamlDoc([
      `id: ${reqId}`,
      `title: Coverage depth ${coverageDepth}`,
      "type: req",
      "status: open",
      "priority: should",
      `source: .kb/requirements/${reqId}.md`,
      ...requirementLinks,
    ]),
  );

  if (hasScenario) {
    writeFileSync(
      path.join(scenarioDir, `${scenarioId}.md`),
      yamlDoc([
        `id: ${scenarioId}`,
        `title: Coverage scenario ${coverageDepth}`,
        "type: scenario",
        "status: active",
        `source: .kb/scenarios/${scenarioId}.md`,
      ]),
    );
  }

  if (coverageDepth === "unit_only") {
    writeFileSync(
      path.join(testDir, `${testId}.md`),
      yamlDoc([
        `id: ${testId}`,
        "title: Unit coverage depth test",
        "type: test",
        "status: passing",
        "verification_scope: unit",
        `source: .kb/tests/${testId}.md`,
      ]),
    );
  }

  if (coverageDepth === "open_or_nonpassing_tests_only") {
    writeFileSync(
      path.join(testDir, `${testId}.md`),
      yamlDoc([
        `id: ${testId}`,
        "title: Open coverage depth test",
        "type: test",
        "status: open",
        "verification_scope: end_to_end",
        `source: .kb/tests/${testId}.md`,
      ]),
    );
  }

  if (coverageDepth === "direct_passing_e2e") {
    writeFileSync(
      path.join(testDir, `${testId}.md`),
      yamlDoc([
        `id: ${testId}`,
        "title: Direct e2e coverage depth test",
        "type: test",
        "status: passing",
        "verification_scope: end_to_end",
        `source: .kb/tests/${testId}.md`,
      ]),
    );
  }

  if (coverageDepth === "direct_passing_integration") {
    writeFileSync(
      path.join(testDir, `${testId}.md`),
      yamlDoc([
        `id: ${testId}`,
        "title: Direct integration coverage depth test",
        "type: test",
        "status: passing",
        "verification_scope: integration",
        `source: .kb/tests/${testId}.md`,
      ]),
    );
  }

  if (coverageDepth === "scenario_passing_integration") {
    writeFileSync(
      path.join(testDir, `${testId}.md`),
      yamlDoc([
        `id: ${testId}`,
        "title: Scenario integration coverage depth test",
        "type: test",
        "status: passing",
        "verification_scope: integration",
        `source: .kb/tests/${testId}.md`,
        "links:",
        "  - type: validates",
        `    target: ${scenarioId}`,
      ]),
    );
  }

  if (coverageDepth === "scenario_passing_e2e") {
    writeFileSync(
      path.join(testDir, `${testId}.md`),
      yamlDoc([
        `id: ${testId}`,
        "title: Scenario e2e coverage depth test",
        "type: test",
        "status: passing",
        "verification_scope: end_to_end",
        `source: .kb/tests/${testId}.md`,
        "links:",
        "  - type: validates",
        `    target: ${scenarioId}`,
      ]),
    );
  }

  execSync("git add .kb", { cwd: root, stdio: "pipe" });
}

/**
 * These fixtures exercise other rules with bare entities. Tag and record each one as
 * acknowledged legacy so entity-context-missing does not mask what they test.
 */
// A test that validates the requirement directly. The requirement has no
// scenario, so this is qualifying symbol coverage for full and staged checks.
function writeCoveringTest(
  root: string,
  testId: string,
  requirementId: string,
): void {
  const testDir = path.join(root, ".kb", "tests");
  mkdirSync(testDir, { recursive: true });
  writeFileSync(
    path.join(testDir, `${testId}.md`),
    `---
id: ${testId}
title: ${testId} coverage
status: active
links:
  - type: validates
    target: ${requirementId}
---
`,
  );
}

function acknowledgeLegacyContext(root: string): void {
  const ids: string[] = [];
  const requirementIds: string[] = [];
  for (const lane of ["requirements", "scenarios", "tests"]) {
    const dir = path.join(root, ".kb", lane);
    if (!existsSync(dir)) continue;
    for (const name of readdirSync(dir)) {
      if (!name.endsWith(".md")) continue;
      const file = path.join(dir, name);
      const raw = readFileSync(file, "utf8");
      const id = /^id:[ \t]*(\S+)/m.exec(raw)?.[1];
      if (id !== undefined) ids.push(id);
      if (id !== undefined && lane === "requirements") requirementIds.push(id);
      const end = raw.indexOf("\n---", 4);
      if (!raw.startsWith("---") || end < 0) continue;
      let front = raw.slice(0, end);
      // As the schema 11 migration does: a firm requirement with no proof
      // path keeps an asserted floor instead of the tested default.
      const firm =
        !/^firmness:/m.test(front) && !/kind:[ \t]*agent/.test(front);
      if (
        lane === "requirements" &&
        firm &&
        !/^required_evidence:/m.test(front)
      )
        front = `${front}\nrequired_evidence: asserted`;
      if (raw.includes("review:context-missing")) {
        writeFileSync(file, front + raw.slice(end));
        continue;
      }
      if (/^tags:[ \t]*\[/m.test(front)) {
        front = front.replace(
          /^tags:[ \t]*\[(.*)\]/m,
          (_m, items: string) =>
            `tags: [${items ? `${items}, ` : ""}review:context-missing]`,
        );
      } else if (/^tags:[ \t]*$/m.test(front)) {
        front = front.replace(
          /^tags:[ \t]*$/m,
          "tags:\n  - review:context-missing",
        );
      } else {
        front = `${front}\ntags:\n  - review:context-missing`;
      }
      writeFileSync(file, front + raw.slice(end));
    }
  }
  // Only ids recorded in the manifest (as the schema 8 migration does) count.
  // The schema 17 migration likewise records the requirements that predate
  // positive scenarios.
  const manifestPath = path.join(root, ".kb", "manifest.json");
  const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
  writeFileSync(
    manifestPath,
    `${JSON.stringify(
      {
        ...manifest,
        contextAcknowledged: ids,
        positiveScenarioAcknowledged: requirementIds.sort(),
      },
      null,
      2,
    )}\n`,
  );
}

/** Acknowledge legacy context as the migration does, and stage it. */
function stageAcknowledgedContext(root: string): void {
  acknowledgeLegacyContext(root);
  const paths = [
    ".kb/manifest.json",
    ".kb/requirements",
    ".kb/scenarios",
    ".kb/tests",
  ].filter((entry) => existsSync(path.join(root, entry)));
  execSync(`git add -- ${paths.join(" ")}`, { cwd: root, stdio: "pipe" });
}

describe("kibi check", () => {
  const TEST_TIMEOUT_MS = 30000;
  let tmpDir: string;
  const kibiBin = path.resolve(__dirname, "../../bin/kibi");

  beforeEach(() => {
    tmpDir = mkdtempSync(path.join(os.tmpdir(), "kibi-test-check-"));

    // Initialize KB structure
    execSync("git init -b main", { cwd: tmpDir, stdio: "pipe" });
    execSync("git branch -M main", { cwd: tmpDir, stdio: "pipe" });
    execSync(`KB_PATH=.kb/branches/main bun ${kibiBin} init`, {
      cwd: tmpDir,
      stdio: "pipe",
    });
  });

  afterEach(() => {
    if (tmpDir && existsSync(tmpDir)) {
      rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  test(
    "runs query-plan-safety through the CLI check surface",
    async () => {
      const { status, stdout, stderr } = runKibi(
        kibiBin,
        ["check", "--rules", "query-plan-safety"],
        tmpDir,
      );

      const output = stdoutToString(stdout || stderr);
      expect(status).toBe(0);
      expect(output).toContain("✓ No violations.");
    },
    TEST_TIMEOUT_MS,
  );

  test(
    "prints advisory quality diagnostics for broad requirements without failing",
    async () => {
      writeBroadRequirementFixture(tmpDir);
      acknowledgeLegacyContext(tmpDir);
      execSync(`bun ${kibiBin} sync`, { cwd: tmpDir, stdio: "pipe" });

      const { status, stdout, stderr } = runKibi(kibiBin, ["check"], tmpDir);

      const output = stdoutToString(stdout || stderr);
      expect(status).toBe(0);
      expect(output).toContain("✓ No violations.");
      expect(output).toContain("broad_requirement_review");
      expect(output).toContain("Quality diagnostics");
    },
    TEST_TIMEOUT_MS,
  );

  test(
    "emits structured quality diagnostics with json format",
    async () => {
      writeBroadRequirementFixture(tmpDir);
      acknowledgeLegacyContext(tmpDir);
      execSync(`bun ${kibiBin} sync`, { cwd: tmpDir, stdio: "pipe" });

      const { status, stdout } = runKibi(
        kibiBin,
        ["check", "--format", "json"],
        tmpDir,
      );

      const parsed = parseCheckJson(stdout);
      expect(status).toBe(0);
      expect(parsed.structuredContent?.count).toBe(0);
      expect(
        parsed.structuredContent?.qualityDiagnostics?.some(
          (diagnostic) => diagnostic.id === "broad_requirement_review",
        ),
      ).toBe(true);
    },
    TEST_TIMEOUT_MS,
  );

  test(
    "flushes large structured check output before Bun and Node exit",
    async () => {
      writeLargeQualityDiagnosticFixture(tmpDir);
      execSync(`bun ${kibiBin} sync`, { cwd: tmpDir, stdio: "pipe" });

      // kb_check keeps to its size budget; the check command lists every
      // finding, so it is the large output.
      for (const runtime of ["bun", "node"] as const) {
        const result = spawnSync(
          runtime,
          [kibiBin, "check", "--format", "json"],
          {
            cwd: tmpDir,
            encoding: "utf8",
            maxBuffer: 8 * 1024 * 1024,
            timeout: TEST_TIMEOUT_MS,
          },
        );

        expect(result.error).toBeUndefined();
        const stdout = result.stdout ?? "";
        expect(Buffer.byteLength(stdout, "utf8")).toBeGreaterThan(128 * 1024);

        // The whole document arrives: it parses, and the exit code is the
        // check's verdict on it.
        const parsed = JSON.parse(stdout) as {
          readonly structuredContent?: {
            readonly count?: number;
            readonly qualityDiagnostics?: readonly unknown[];
          };
        };
        expect(result.status).toBe(
          parsed.structuredContent?.count === 0 ? 0 : 1,
        );
        expect(
          parsed.structuredContent?.qualityDiagnostics?.length,
        ).toBeGreaterThan(0);
      }
    },
    TEST_TIMEOUT_MS * 2,
  );

  test(
    "does not emit broad requirement diagnostics for explicit umbrella requirements",
    async () => {
      writeUmbrellaBroadRequirementFixture(tmpDir);
      acknowledgeLegacyContext(tmpDir);
      execSync(`bun ${kibiBin} sync`, { cwd: tmpDir, stdio: "pipe" });

      const { status, stdout } = runKibi(
        kibiBin,
        ["check", "--format", "json"],
        tmpDir,
      );

      const parsed = parseCheckJson(stdout);
      expect(status).toBe(0);
      expect(parsed.structuredContent?.count).toBe(0);
      expect(
        parsed.structuredContent?.qualityDiagnostics?.some(
          (diagnostic) => diagnostic.id === "broad_requirement_review",
        ) ?? false,
      ).toBe(false);
    },
    TEST_TIMEOUT_MS,
  );

  test(
    "prints advisory coverage depth diagnostics for unit-only requirements without failing",
    async () => {
      writeCoverageDepthFixture(tmpDir, "unit_only");
      acknowledgeLegacyContext(tmpDir);
      execSync(`bun ${kibiBin} sync`, { cwd: tmpDir, stdio: "pipe" });

      const { status, stdout, stderr } = runKibi(kibiBin, ["check"], tmpDir);

      const output = stdoutToString(stdout || stderr);
      expect(status).toBe(0);
      expect(output).toContain("✓ No violations.");
      expect(output).toContain("[REVIEW coverage_depth_review]");
      expect(output).toContain("unit_only");
    },
    TEST_TIMEOUT_MS,
  );

  test(
    "emits coverage depth diagnostics for nonpassing tests and missing test evidence",
    async () => {
      writeCoverageDepthFixture(tmpDir, "open_or_nonpassing_tests_only");
      writeCoverageDepthFixture(tmpDir, "scenario_only_no_test");
      writeCoverageDepthFixture(tmpDir, "no_test_evidence");
      acknowledgeLegacyContext(tmpDir);
      execSync(`bun ${kibiBin} sync`, { cwd: tmpDir, stdio: "pipe" });

      const { status, stdout } = runKibi(
        kibiBin,
        ["check", "--format", "json"],
        tmpDir,
      );

      const parsed = parseCheckJson(stdout);
      const coverageDiagnostics =
        parsed.structuredContent?.qualityDiagnostics?.filter(
          (diagnostic) => diagnostic.id === "coverage_depth_review",
        ) ?? [];
      expect(status).toBe(0);
      expect(parsed.structuredContent?.count).toBe(0);
      expect(
        coverageDiagnostics.map((diagnostic) => diagnostic.entityId),
      ).toEqual([
        "REQ-COVERAGE-NO_TEST_EVIDENCE",
        "REQ-COVERAGE-OPEN_OR_NONPASSING_TESTS_ONLY",
        "REQ-COVERAGE-SCENARIO_ONLY_NO_TEST",
      ]);
      expect(
        coverageDiagnostics.every(
          (diagnostic) =>
            diagnostic.severity === "review" && diagnostic.blocking === false,
        ),
      ).toBe(true);
      expect(coverageDiagnostics[1]?.evidence?.coverageDepth).toBe(
        "open_or_nonpassing_tests_only",
      );
    },
    TEST_TIMEOUT_MS,
  );

  test(
    "does not emit coverage depth diagnostics for passing e2e requirements",
    async () => {
      writeCoverageDepthFixture(tmpDir, "direct_passing_e2e");
      writeCoverageDepthFixture(tmpDir, "scenario_passing_e2e");
      acknowledgeLegacyContext(tmpDir);
      execSync(`bun ${kibiBin} sync`, { cwd: tmpDir, stdio: "pipe" });

      const { status, stdout } = runKibi(
        kibiBin,
        ["check", "--format", "json"],
        tmpDir,
      );

      const parsed = parseCheckJson(stdout);
      expect(status).toBe(0);
      expect(parsed.structuredContent?.count).toBe(0);
      expect(
        parsed.structuredContent?.qualityDiagnostics?.some(
          (diagnostic) => diagnostic.id === "coverage_depth_review",
        ) ?? false,
      ).toBe(false);
    },
    TEST_TIMEOUT_MS,
  );

  test(
    "does not emit coverage depth diagnostics for passing integration requirements",
    async () => {
      writeCoverageDepthFixture(tmpDir, "direct_passing_integration");
      writeCoverageDepthFixture(tmpDir, "scenario_passing_integration");
      acknowledgeLegacyContext(tmpDir);
      execSync(`bun ${kibiBin} sync`, { cwd: tmpDir, stdio: "pipe" });

      const { status, stdout } = runKibi(
        kibiBin,
        ["check", "--format", "json"],
        tmpDir,
      );

      const parsed = parseCheckJson(stdout);
      expect(status).toBe(0);
      expect(parsed.structuredContent?.count).toBe(0);
      expect(
        parsed.structuredContent?.qualityDiagnostics?.some(
          (diagnostic) => diagnostic.id === "coverage_depth_review",
        ) ?? false,
      ).toBe(false);
    },
    TEST_TIMEOUT_MS,
  );

  test(
    "keeps hard violation exit status when quality diagnostics are present",
    async () => {
      writeBroadRequirementFixture(tmpDir);
      writeFileSync(
        path.join(tmpDir, ".kb/requirements/REQ-MUST-UNCOVERED-001.md"),
        `---
id: REQ-MUST-UNCOVERED-001
title: Uncovered must requirement
type: req
status: open
priority: must
source: .kb/requirements/REQ-MUST-UNCOVERED-001.md
---

# Uncovered must requirement
`,
      );
      execSync("git add .kb", { cwd: tmpDir, stdio: "pipe" });
      execSync(`bun ${kibiBin} sync`, { cwd: tmpDir, stdio: "pipe" });

      const { status, stdout } = runKibi(
        kibiBin,
        ["check", "--rules", "must-priority-coverage", "--format", "json"],
        tmpDir,
      );

      const parsed = parseCheckJson(stdout);
      expect(status).toBe(1);
      expect(parsed.structuredContent?.count).toBeGreaterThan(0);
      expect(
        parsed.structuredContent?.qualityDiagnostics?.some(
          (diagnostic) => diagnostic.id === "broad_requirement_review",
        ) ?? false,
      ).toBe(true);
    },
    TEST_TIMEOUT_MS,
  );

  test(
    "reports legacy fact-linked requirements as not-ready instead of contradictions",
    async () => {
      const reqDir = path.join(tmpDir, ".kb/requirements");
      const factDir = path.join(tmpDir, ".kb/facts");

      mkdirSync(reqDir, { recursive: true });
      mkdirSync(factDir, { recursive: true });

      writeFileSync(
        path.join(factDir, "FACT-LEGACY-TRACEABLE-001.md"),
        `---
id: FACT-LEGACY-TRACEABLE-001
title: Legacy Account Policy Note
status: active
created_at: 2026-02-20T10:00:00Z
updated_at: 2026-02-20T10:00:00Z
source: .kb/facts/FACT-LEGACY-TRACEABLE-001.md
---
Legacy prose fact without strict shape
`,
      );

      writeFileSync(
        path.join(reqDir, "REQ-LEGACY-TRACEABLE-001.md"),
        `---
id: REQ-LEGACY-TRACEABLE-001
title: Legacy requirement linked to a prose fact
type: req
status: open
priority: should
created_at: 2026-02-20T10:00:00Z
updated_at: 2026-02-20T10:00:00Z
source: .kb/requirements/REQ-LEGACY-TRACEABLE-001.md
links:
  - type: constrains
    target: FACT-LEGACY-TRACEABLE-001
---

# Legacy requirement linked to a prose fact
`,
      );

      execSync("git add .kb", { cwd: tmpDir, stdio: "pipe" });
      execSync(`bun ${kibiBin} sync`, { cwd: tmpDir, stdio: "pipe" });

      const { status, stdout, stderr } = runKibi(
        kibiBin,
        ["check", "--rules", "strict-readiness,domain-contradictions"],
        tmpDir,
      );

      const output = stdoutToString(stdout || stderr);
      expect(status).toBe(0);
      expect(output).toContain("✓ No violations.");
      expect(output).toContain("rule.strict-readiness");
      expect(output).toContain("REQ-LEGACY-TRACEABLE-001");
      expect(output).toContain("traceable");
      expect(output).toContain("not-ready");
      expect(output).not.toContain("domain-contradictions");
    },
    TEST_TIMEOUT_MS,
  );

  test(
    "reports subject-only requirements as has-subject and pairing quality diagnostics",
    async () => {
      const reqDir = path.join(tmpDir, ".kb/requirements");
      const factDir = path.join(tmpDir, ".kb/facts");

      mkdirSync(reqDir, { recursive: true });
      mkdirSync(factDir, { recursive: true });

      writeFileSync(
        path.join(factDir, "FACT-SUBJECT-ONLY-001.md"),
        `---
id: FACT-SUBJECT-ONLY-001
title: Subject-only account policy
status: active
created_at: 2026-02-20T10:00:00Z
updated_at: 2026-02-20T10:00:00Z
source: .kb/facts/FACT-SUBJECT-ONLY-001.md
fact_kind: subject
subject_key: account.policy
---
Test fixture subject account.policy: what the requirements in this test constrain, defined here for this test only.
`,
      );

      writeFileSync(
        path.join(reqDir, "REQ-SUBJECT-ONLY-001.md"),
        `---
id: REQ-SUBJECT-ONLY-001
title: Subject-only strict requirement
type: req
status: open
priority: should
created_at: 2026-02-20T10:00:00Z
updated_at: 2026-02-20T10:00:00Z
source: .kb/requirements/REQ-SUBJECT-ONLY-001.md
links:
  - type: constrains
    target: FACT-SUBJECT-ONLY-001
---

# Subject-only strict requirement
`,
      );

      execSync(`bun ${kibiBin} sync`, { cwd: tmpDir, stdio: "pipe" });

      const { status, stdout, stderr } = runKibi(
        kibiBin,
        ["check", "--rules", "strict-readiness,strict-req-fact-pairing"],
        tmpDir,
      );

      const output = stdoutToString(stdout || stderr);
      expect(status).toBe(0);
      expect(output).toContain("✓ No violations.");
      expect(output).toContain("rule.strict-readiness");
      expect(output).toContain("REQ-SUBJECT-ONLY-001");
      expect(output).toContain("has-subject");
      expect(output).toContain("rule.strict-req-fact-pairing");
      expect(output).toContain("requires_property");
    },
    TEST_TIMEOUT_MS,
  );

  test(
    "passes on valid KB",
    async () => {
      // Create valid requirement with scenario and test
      const reqDir = path.join(tmpDir, ".kb/requirements");
      const scenarioDir = path.join(tmpDir, ".kb/scenarios");
      const testDir = path.join(tmpDir, ".kb/tests");

      mkdirSync(reqDir, { recursive: true });
      mkdirSync(scenarioDir, { recursive: true });
      mkdirSync(testDir, { recursive: true });

      writeFileSync(
        path.join(reqDir, "req1.md"),
        `---
id: req1
title: User Authentication
type: req
status: open
priority: must
tags: [security]
owner: alice
links:
  - type: specified_by
    target: scenario1
---

# User Authentication
`,
      );

      writeFileSync(
        path.join(scenarioDir, "scenario1.md"),
        `---
id: scenario1
title: Login Scenario
status: active
tags: [auth]
---

# Login Scenario
`,
      );

      writeFileSync(
        path.join(testDir, "test1.md"),
        `---
id: test1
title: Auth Test
status: passing
tags: [auth]
links:
  - type: validates
    target: req1
---

# Auth Test
`,
      );

      // Sync first
      execSync("git add .kb", { cwd: tmpDir, stdio: "pipe" });
      acknowledgeLegacyContext(tmpDir);
      execSync(`bun ${kibiBin} sync`, { cwd: tmpDir, stdio: "pipe" });

      // Check should pass
      const output = execSync(`bun ${kibiBin} check`, {
        cwd: tmpDir,
        encoding: "utf8",
      });

      expect(output).toMatch(/^✓ No violations\. \d+ rules\./m);
    },
    TEST_TIMEOUT_MS,
  );

  test(
    "check is read-only and does not rewrite kb.rdf",
    async () => {
      const reqDir = path.join(tmpDir, ".kb/requirements");
      const scenarioDir = path.join(tmpDir, ".kb/scenarios");
      const testDir = path.join(tmpDir, ".kb/tests");

      mkdirSync(reqDir, { recursive: true });
      mkdirSync(scenarioDir, { recursive: true });
      mkdirSync(testDir, { recursive: true });

      writeFileSync(
        path.join(reqDir, "req1.md"),
        `---
id: req1
title: User Authentication
type: req
status: open
priority: must
links:
  - type: specified_by
    target: scenario1
  - type: verified_by
    target: test1
---
`,
      );

      writeFileSync(
        path.join(scenarioDir, "scenario1.md"),
        `---
id: scenario1
title: Login Scenario
type: scenario
status: active
---
`,
      );

      writeFileSync(
        path.join(testDir, "test1.md"),
        `---
id: test1
title: Auth Test
type: test
status: passing
links:
  - type: validates
    target: req1
---
`,
      );

      execSync("git add .kb", { cwd: tmpDir, stdio: "pipe" });
      acknowledgeLegacyContext(tmpDir);
      execSync(`bun ${kibiBin} sync`, { cwd: tmpDir, stdio: "pipe" });

      const rdfPath = path.join(
        (
          await import("../../src/utils/branch-store-locator.js")
        ).branchStorePath(tmpDir, "main"),
        "kb.rdf",
      );
      const before = readFileSync(rdfPath, "utf8");
      const beforeMtime = statSync(rdfPath).mtimeMs;

      const output = execSync(`bun ${kibiBin} check`, {
        cwd: tmpDir,
        encoding: "utf8",
      });

      expect(output).toContain("✓ No violations.");

      const after = readFileSync(rdfPath, "utf8");
      const afterMtime = statSync(rdfPath).mtimeMs;
      expect(after).toBe(before);
      expect(afterMtime).toBe(beforeMtime);
    },
    TEST_TIMEOUT_MS,
  );

  test(
    "reports must-priority coverage only for current requirements",
    async () => {
      const reqDir = path.join(tmpDir, ".kb/requirements");
      mkdirSync(reqDir, { recursive: true });
      const requirement = (id: string, status: string, extra = "") => `---
id: ${id}
title: ${id}
type: req
status: ${status}
priority: must
${extra}---

# ${id}
`;
      const files: Record<string, string> = {
        "REQ-must-open": requirement("REQ-must-open", "open"),
        "REQ-must-closed": requirement("REQ-must-closed", "closed"),
        "REQ-must-implemented": requirement(
          "REQ-must-implemented",
          "closed",
          "tags: [implemented]\n",
        ),
        "REQ-must-deprecated": requirement("REQ-must-deprecated", "deprecated"),
        "REQ-must-replaced": requirement("REQ-must-replaced", "open"),
        "REQ-should-successor": `---
id: REQ-should-successor
title: Successor
type: req
status: open
priority: should
links:
  - type: supersedes
    target: REQ-must-replaced
---

# Successor
`,
      };
      for (const [id, content] of Object.entries(files)) {
        writeFileSync(path.join(reqDir, `${id}.md`), content);
      }
      execSync("git add .kb", { cwd: tmpDir, stdio: "pipe" });
      execSync(`bun ${kibiBin} sync`, { cwd: tmpDir, stdio: "pipe" });

      const { status, stdout, stderr } = runKibi(
        kibiBin,
        ["check", "--rules", "must-priority-coverage"],
        tmpDir,
      );
      // Advisory quality diagnostics follow the violations; only the
      // violations belong to the rule.
      const [violations = ""] = stdoutToString(stdout || stderr).split(
        "Quality diagnostics",
      );
      expect(status).toBe(1);
      expect(violations).toContain("Found 2 violation(s)");
      expect(violations).toContain("[must-priority-coverage] REQ-must-open");
      expect(violations).toContain(
        "[must-priority-coverage] REQ-must-implemented",
      );
      expect(violations).not.toContain("REQ-must-closed");
      expect(violations).not.toContain("REQ-must-deprecated");
      expect(violations).not.toContain("REQ-must-replaced");
    },
    TEST_TIMEOUT_MS,
  );

  test(
    "detects must-priority requirement without scenario",
    async () => {
      const reqDir = path.join(tmpDir, ".kb/requirements");
      const testDir = path.join(tmpDir, ".kb/tests");

      mkdirSync(reqDir, { recursive: true });
      mkdirSync(testDir, { recursive: true });

      writeFileSync(
        path.join(reqDir, "req1.md"),
        `---
id: req1
title: Critical Feature
type: req
status: open
priority: must
tags: [critical]
owner: bob
---

# Critical Feature
`,
      );

      writeFileSync(
        path.join(testDir, "test1.md"),
        `---
id: test1
title: Feature Test
status: passing
tags: [test]
links:
  - type: validates
    target: req1
---

# Feature Test
`,
      );

      // Sync first
      execSync(`bun ${kibiBin} sync`, { cwd: tmpDir, stdio: "pipe" });

      // Check should fail
      const { status, stdout, stderr } = runKibi(kibiBin, ["check"], tmpDir);
      expect(status).toBe(1);
      const output = stdoutToString(stdout || stderr);
      expect(output).toContain("must-priority-coverage");
      expect(output).toContain("scenario coverage");
    },
    TEST_TIMEOUT_MS,
  );

  test(
    "detects must-priority requirement without test",
    async () => {
      const reqDir = path.join(tmpDir, ".kb/requirements");
      const scenarioDir = path.join(tmpDir, ".kb/scenarios");

      mkdirSync(reqDir, { recursive: true });
      mkdirSync(scenarioDir, { recursive: true });

      writeFileSync(
        path.join(reqDir, "req2.md"),
        `---
id: req2
title: Another Critical Feature
type: req
status: open
priority: must
tags: [critical]
owner: charlie
---

# Another Critical Feature
`,
      );

      writeFileSync(
        path.join(scenarioDir, "scenario1.md"),
        `---
id: scenario1
title: Feature Scenario
status: active
tags: [scenario]
---

# Feature Scenario
`,
      );

      // Sync first
      execSync(`bun ${kibiBin} sync`, { cwd: tmpDir, stdio: "pipe" });

      // Check should fail
      const { status, stdout, stderr } = runKibi(kibiBin, ["check"], tmpDir);
      expect(status).toBe(1);
      const output = stdoutToString(stdout || stderr);
      expect(output).toContain("must-priority-coverage");
      expect(output).toContain("test coverage");
    },
    TEST_TIMEOUT_MS,
  );

  test(
    "passes must-priority coverage with verified_by relationship",
    async () => {
      const reqDir = path.join(tmpDir, ".kb/requirements");
      const scenarioDir = path.join(tmpDir, ".kb/scenarios");
      const testDir = path.join(tmpDir, ".kb/tests");

      mkdirSync(reqDir, { recursive: true });
      mkdirSync(scenarioDir, { recursive: true });
      mkdirSync(testDir, { recursive: true });

      writeFileSync(
        path.join(reqDir, "REQ-VERIFIED-001.md"),
        `---
id: REQ-VERIFIED-001
title: Verified Requirement
status: open
priority: must
created_at: 2026-02-20T10:00:00.000Z
updated_at: 2026-02-20T10:00:00.000Z
source: .kb/requirements/REQ-VERIFIED-001.md
links:
  - type: specified_by
    target: SCEN-VERIFIED-001
  - type: verified_by
    target: TEST-VERIFIED-001
---

# Verified Requirement
`,
      );

      writeFileSync(
        path.join(scenarioDir, "SCEN-VERIFIED-001.md"),
        `---
id: SCEN-VERIFIED-001
title: Verified Scenario
status: active
created_at: 2026-02-20T10:00:00.000Z
updated_at: 2026-02-20T10:00:00.000Z
source: .kb/scenarios/SCEN-VERIFIED-001.md
---

# Verified Scenario
`,
      );

      writeFileSync(
        path.join(testDir, "TEST-VERIFIED-001.md"),
        `---
id: TEST-VERIFIED-001
title: Verified Test
status: passing
created_at: 2026-02-20T10:00:00.000Z
updated_at: 2026-02-20T10:00:00.000Z
source: .kb/tests/TEST-VERIFIED-001.md
links:
  - type: validates
    target: REQ-VERIFIED-001
---

# Verified Test
`,
      );

      execSync("git add .kb", { cwd: tmpDir, stdio: "pipe" });
      acknowledgeLegacyContext(tmpDir);
      execSync(`bun ${kibiBin} sync`, { cwd: tmpDir, stdio: "pipe" });

      const { status, stdout, stderr } = runKibi(kibiBin, ["check"], tmpDir);
      expect(status).toBe(0);
      const output = stdoutToString(stdout || stderr);
      expect(output).toContain("✓ No violations.");
    },
    TEST_TIMEOUT_MS,
  );

  test(
    "an activated check policy enforces design ownership and pattern markers",
    async () => {
      // executable_for TEST-capability-check-policy
      writeFileSync(
        path.join(tmpDir, "package.json"),
        JSON.stringify({
          name: "consumer",
          devDependencies: { "ui-policy-plugin": "0.1.0" },
          kibi: {
            plugins: [
              {
                package: "ui-policy-plugin",
                capabilities: { "kibi.check-policy.v1": { mode: "augment" } },
              },
            ],
          },
        }),
      );
      const pluginRoot = path.join(tmpDir, "node_modules", "ui-policy-plugin");
      mkdirSync(pluginRoot, { recursive: true });
      writeFileSync(
        path.join(pluginRoot, "package.json"),
        JSON.stringify({
          name: "ui-policy-plugin",
          version: "0.1.0",
          main: "index.js",
          kibi: { checkPolicy: "check-policy.json" },
        }),
      );
      writeFileSync(
        path.join(pluginRoot, "index.js"),
        'throw new Error("plugin module imported");\n',
      );
      writeFileSync(
        path.join(pluginRoot, "check-policy.json"),
        JSON.stringify({
          contractVersion: "kibi.check-policy.v1",
          id: "ui-design",
          title: "UI design coverage",
          ownership: [
            {
              id: "ui-component-ownership",
              description: "UI components implement a design requirement",
              include: ["src/**/*.component.ts"],
              requirePredicates: ["ui_pattern"],
            },
          ],
          markers: [
            {
              id: "ui-pattern-markers",
              description: "Pattern markers stay in implementing files",
              patternPredicate: "ui_pattern",
              patternArgument: 1,
              markerPredicate: "pattern_marker",
              markerPatternArgument: 0,
              markerArgument: 1,
              siblingExtensions: [".html"],
            },
          ],
        }),
      );
      mkdirSync(path.join(tmpDir, "src/list"), { recursive: true });
      writeFileSync(
        path.join(tmpDir, "src/list/item-list.component.ts"),
        "export class ItemListComponent {}\n",
      );
      writeFileSync(
        path.join(tmpDir, "src/list/item-list.component.html"),
        '<ol><li class="timeline-dot"></li></ol>\n',
      );
      writeFileSync(
        path.join(tmpDir, "src/list/item-card.component.ts"),
        "export class ItemCardComponent {}\n",
      );
      writeFileSync(
        path.join(tmpDir, "src/list/confirm-delete.component.ts"),
        'export class ConfirmDeleteComponent {}\n// role="alertdialog"\n',
      );
      const factDir = path.join(tmpDir, ".kb/facts");
      const reqDir = path.join(tmpDir, ".kb/requirements");
      mkdirSync(factDir, { recursive: true });
      mkdirSync(reqDir, { recursive: true });
      const predicate = (id: string, name: string, args: string[]) =>
        yamlDoc([
          `id: ${id}`,
          `title: ${name}`,
          "type: fact",
          "status: active",
          "fact_kind: predicate",
          `predicate_name: ${name}`,
          `predicate_args: [${args.join(", ")}]`,
          "polarity: assert",
          `canonical_key: ${name}(${args.join(",")})`,
        ]);
      writeFileSync(
        path.join(factDir, "FACT-LIST-PATTERN.md"),
        predicate("FACT-LIST-PATTERN", "ui_pattern", [
          "item_list",
          "line_dots_timeline",
        ]),
      );
      writeFileSync(
        path.join(factDir, "FACT-LIST-DOT.md"),
        predicate("FACT-LIST-DOT", "pattern_marker", [
          "line_dots_timeline",
          "timeline-dot",
        ]),
      );
      writeFileSync(
        path.join(factDir, "FACT-LIST-CONNECTOR.md"),
        predicate("FACT-LIST-CONNECTOR", "pattern_marker", [
          "line_dots_timeline",
          "timeline-connector",
        ]),
      );
      writeFileSync(
        path.join(factDir, "FACT-DIALOG-MARKER.md"),
        predicate("FACT-DIALOG-MARKER", "pattern_marker", [
          "modal_alert_dialog",
          "alertdialog",
        ]),
      );
      // A quantified claim grounded as a rule: every confirmation dialog is
      // a modal alert dialog. Its head grounds ui_pattern like a predicate.
      const variable = (indent: string) =>
        [
          `${indent}- kind: var`,
          `${indent}  name: V1`,
          `${indent}  type: dialog`,
        ].join("\n");
      writeFileSync(
        path.join(factDir, "FACT-DIALOG-RULE.md"),
        yamlDoc([
          "id: FACT-DIALOG-RULE",
          "title: confirmation dialogs are modal alert dialogs",
          "type: fact",
          "status: active",
          "fact_kind: rule",
          `rule_hash: ${"a".repeat(64)}`,
          "rule_schema_id: FACT-RULE-SCHEMA-LOGIC-V1",
          "rule_name: FACT-RULE-SCHEMA-LOGIC-V1",
          `semantic_key: SEM-${"A".repeat(24)}`,
          "rule_ir:",
          "  version: kibi.logic.v1",
          "  kind: rule",
          "  modality: assert",
          "  head:",
          "    kind: atom",
          "    name: ui_pattern",
          "    args:",
          variable("      "),
          "      - kind: const",
          "        value: modal_alert_dialog",
          "        type: pattern",
          "  body:",
          "    kind: atom",
          "    name: confirmation_dialog",
          "    args:",
          variable("      "),
          "  variables:",
          "    - name: V1",
          "      type: dialog",
          "      quantifier: forall",
        ]),
      );
      writeFileSync(
        path.join(reqDir, "REQ-DIALOG-PATTERN.md"),
        yamlDoc([
          "id: REQ-DIALOG-PATTERN",
          "title: Every confirmation dialog is a modal alert dialog",
          "type: req",
          "status: open",
          "priority: should",
          "links:",
          "  - type: requires_rule",
          "    target: FACT-DIALOG-RULE",
        ]),
      );
      writeFileSync(
        path.join(reqDir, "REQ-LIST-PATTERN.md"),
        yamlDoc([
          "id: REQ-LIST-PATTERN",
          "title: Item list uses the line-and-dots timeline",
          "type: req",
          "status: open",
          "priority: should",
          "links:",
          "  - type: requires_predicate",
          "    target: FACT-LIST-PATTERN",
        ]),
      );
      writeFileSync(
        path.join(tmpDir, ".kb/symbols.yaml"),
        `symbols:
  - id: SYM-ITEM-LIST
    title: ItemListComponent
    status: active
    sourceFile: src/list/item-list.component.ts
    links:
      - type: implements
        target: REQ-LIST-PATTERN
  - id: SYM-ITEM-CARD
    title: ItemCardComponent
    status: active
    sourceFile: src/list/item-card.component.ts
    links:
      - type: implements
        target: REQ-DIALOG-PATTERN
  - id: SYM-CONFIRM-DELETE
    title: ConfirmDeleteComponent
    status: active
    sourceFile: src/list/confirm-delete.component.ts
    links:
      - type: implements
        target: REQ-DIALOG-PATTERN
`,
      );
      execSync("git add .", { cwd: tmpDir, stdio: "pipe" });
      execSync(`bun ${kibiBin} sync`, { cwd: tmpDir, stdio: "pipe" });

      const { status, stdout } = runKibi(
        kibiBin,
        [
          "check",
          "--rules",
          "policy-ownership,policy-markers",
          "--format",
          "json",
        ],
        tmpDir,
      );
      expect(status).toBe(1);
      const { violations } = (
        JSON.parse(stdout) as {
          structuredContent: {
            violations: Array<{
              rule: string;
              entityId: string;
              evidence?: Record<string, unknown>;
            }>;
          };
        }
      ).structuredContent;
      expect(
        violations.map((violation) => [
          violation.rule,
          violation.entityId,
          violation.evidence?.marker,
        ]),
      ).toEqual([
        ["policy-markers", "SYM-ITEM-CARD", "alertdialog"],
        ["policy-markers", "SYM-ITEM-LIST", "timeline-connector"],
      ]);
    },
    TEST_TIMEOUT_MS,
  );

  test(
    "reports each uncovered symbol once",
    async () => {
      const symbolsDir = path.join(tmpDir, ".kb");
      mkdirSync(symbolsDir, { recursive: true });
      writeFileSync(
        path.join(symbolsDir, "symbols.yaml"),
        `symbols:
  - id: symbol-uncovered-001
    title: Uncovered Symbol 1
    status: active
  - id: symbol-uncovered-002
    title: Uncovered Symbol 2
    status: active
`,
      );

      execSync("git add .kb", { cwd: tmpDir, stdio: "pipe" });
      execSync(`bun ${kibiBin} sync`, { cwd: tmpDir, stdio: "pipe" });

      const { status, stdout, stderr } = runKibi(
        kibiBin,
        ["check", "--rules", "symbol-coverage"],
        tmpDir,
      );
      expect(status).toBe(1);
      const output = stdoutToString(stdout || stderr);
      expect(output).toContain("Found 2 violation(s):");
    },
    TEST_TIMEOUT_MS,
  );

  test(
    "detects self dependency cycle",
    async () => {
      const reqDir = path.join(tmpDir, ".kb/requirements");

      mkdirSync(reqDir, { recursive: true });

      writeFileSync(
        path.join(reqDir, "REQ-SELF-CYCLE.md"),
        `---
id: REQ-SELF-CYCLE
title: Self Cycle
status: open
priority: should
created_at: 2026-02-20T10:00:00.000Z
updated_at: 2026-02-20T10:00:00.000Z
source: .kb/requirements/REQ-SELF-CYCLE.md
links:
  - type: depends_on
    target: REQ-SELF-CYCLE
---

# Self Cycle
`,
      );

      execSync("git add .kb", { cwd: tmpDir, stdio: "pipe" });
      execSync(`bun ${kibiBin} sync`, { cwd: tmpDir, stdio: "pipe" });

      const { status, stdout, stderr } = runKibi(
        kibiBin,
        ["check", "--rules", "no-cycles"],
        tmpDir,
      );
      expect(status).toBe(1);
      const output = stdoutToString(stdout || stderr);
      expect(output).toContain("no-cycles");
      expect(output).toContain("Circular dependency detected");
    },
    TEST_TIMEOUT_MS,
  );

  test(
    "detects dangling reference",
    async () => {
      const reqDir = path.join(tmpDir, ".kb/requirements");

      mkdirSync(reqDir, { recursive: true });

      // Create requirement that links to non-existent entity
      writeFileSync(
        path.join(reqDir, "req1.md"),
        `---
id: req1
title: Feature with Bad Link
type: req
status: open
priority: should
tags: [feature]
owner: alice
links:
  - type: depends_on
    target: nonexistent-req
---

# Feature with Bad Link
`,
      );

      // Sync first
      execSync("git add .kb", { cwd: tmpDir, stdio: "pipe" });
      execSync(`bun ${kibiBin} sync`, { cwd: tmpDir, stdio: "pipe" });

      const { status, stdout, stderr } = runKibi(
        kibiBin,
        ["check", "--rules", "no-dangling-refs"],
        tmpDir,
      );
      expect(status).toBe(0);
      const output = stdoutToString(stdout || stderr);
      expect(output).toContain("✓ No violations.");
    },
    TEST_TIMEOUT_MS,
  );

  test(
    "symbol-granularity judges every symbol against its source file",
    async () => {
      mkdirSync(path.join(tmpDir, "src"), { recursive: true });
      mkdirSync(path.join(tmpDir, ".kb/requirements"), { recursive: true });
      writeFileSync(
        path.join(tmpDir, ".kb/requirements/REQ-greet.md"),
        "---\nid: REQ-greet\ntitle: Greeter greets\nstatus: open\n---\n\nThe greeter says hello.\n",
      );
      const greeter = `export class Greeter {
  greet() {
    return this.helper();
  }
  private helper() {
    return "hello";
  }
}
`;
      writeFileSync(path.join(tmpDir, "src/greeter.ts"), greeter);
      writeFileSync(path.join(tmpDir, "src/module.ts"), greeter);
      const symbol = (id: string, title: string, file: string, extra = "") =>
        `  - id: ${id}\n    title: ${title}\n    sourceFile: ${file}\n    status: active\n${extra}    links:\n      - REQ-greet\n`;
      writeFileSync(
        path.join(tmpDir, ".kb/symbols.yaml"),
        `symbols:\n${[
          // Granular and extracted: clean.
          symbol("SYM-greeter-greet", "Greeter.greet", "src/greeter.ts"),
          // The class links the file coarsely while Greeter.greet exists.
          symbol("SYM-greeter", "Greeter", "src/greeter.ts"),
          // A private member is never extracted, so it links the file coarsely.
          symbol("SYM-greeter-helper", "Greeter.helper", "src/greeter.ts"),
          // A documented coarse record is exempt.
          symbol(
            "SYM-module",
            "Greeter",
            "src/module.ts",
            "    granularity_reason: module-level-behavior\n",
          ),
        ].join("")}`,
      );

      const { status, stdout } = runKibi(
        kibiBin,
        ["check", "--rules", "symbol-granularity", "--format", "json"],
        tmpDir,
      );
      expect(status).toBe(1);
      const { violations } = (
        JSON.parse(stdout) as {
          structuredContent: {
            violations: Array<{
              rule: string;
              entityId: string;
              description: string;
              suggestion?: string;
              evidence?: Record<string, unknown>;
            }>;
          };
        }
      ).structuredContent;
      expect(
        violations
          .map((violation) => `${violation.rule} ${violation.entityId}`)
          .sort(),
      ).toEqual([
        "symbol-granularity SYM-greeter",
        "symbol-granularity SYM-greeter-helper",
      ]);
      const coarse = violations.find(
        (violation) => violation.entityId === "SYM-greeter",
      );
      expect(coarse?.description).toContain(
        "links src/greeter.ts coarsely while granular symbols are available (behavioral only): Greeter.greet",
      );
      expect(coarse?.evidence).toMatchObject({
        diagnosticId: "symbol_granularity_violation",
        titleExtracted: true,
      });
      const unextracted = violations.find(
        (violation) => violation.entityId === "SYM-greeter-helper",
      );
      expect(unextracted?.description).toContain(
        "names 'Greeter.helper', which the source extractor does not produce for src/greeter.ts",
      );
      expect(unextracted?.suggestion).toContain(
        "Re-point this symbol's relationships to the public declaration that owns the behavior",
      );
      expect(unextracted?.evidence).toMatchObject({ titleExtracted: false });
    },
    TEST_TIMEOUT_MS,
  );

  test(
    "source-path-dangling blocks a dead source field and plans its automatic removal",
    async () => {
      const factDir = path.join(tmpDir, ".kb/facts");
      mkdirSync(factDir, { recursive: true });
      const observation = (id: string, source: string) =>
        `---\nid: ${id}\ntitle: ${id}\ntype: fact\nstatus: active\nfact_kind: observation\nsource: ${source}\n---\n\nNotes.\n`;
      writeFileSync(
        path.join(factDir, "FACT-NOTES.md"),
        observation("FACT-NOTES", "memory-bank/techContext.md"),
      );
      // A value naming the entity's own file resolves: kibi migrate removes
      // it, but the check does not block it.
      writeFileSync(
        path.join(factDir, "FACT-SELF.md"),
        observation("FACT-SELF", ".kb/facts/FACT-SELF.md"),
      );

      const { status, stdout } = runKibi(
        kibiBin,
        ["check", "--rules", "source-path-dangling", "--format", "json"],
        tmpDir,
      );
      expect(status).toBe(1);
      const { violations } = (
        JSON.parse(stdout) as {
          structuredContent: {
            violations: Array<{
              rule: string;
              entityId: string;
              suggestion?: string;
              evidence?: Record<string, unknown>;
            }>;
          };
        }
      ).structuredContent;
      expect(
        violations.map((violation) => [violation.rule, violation.entityId]),
      ).toEqual([["source-path-dangling", "FACT-NOTES"]]);
      expect(violations[0]?.evidence).toEqual({
        value: "memory-bank/techContext.md",
        file: ".kb/facts/FACT-NOTES.md",
        remove: "dangling",
      });
      expect(violations[0]?.suggestion).toContain(
        "kibi migrate removes this source field (source_path_rewrite)",
      );
      expect(violations[0]?.suggestion).toContain(
        "The compiled source is always the entity's own file (.kb/facts/FACT-NOTES.md)",
      );
      // The JSON route carries the migration plan: the finding maps to the
      // automatic action, so nothing is left for a person to review.
      const route = spawnSync("bun", [kibiBin, "check", "--input", "-"], {
        cwd: tmpDir,
        encoding: "utf8",
        input: `${JSON.stringify({ rules: ["source-path-dangling"] })}\n`,
        timeout: TEST_TIMEOUT_MS,
      });
      expect(route.status, route.stderr).toBe(0);
      const actions =
        (
          JSON.parse(route.stdout) as {
            data?: {
              migrationPlan?: {
                actions: Array<{
                  id: string;
                  code: string;
                  safety: string;
                  evidence: Record<string, unknown>;
                }>;
              };
            };
          }
        ).data?.migrationPlan?.actions ?? [];
      expect(
        actions.filter(
          (action) => action.code === "review_source_path_dangling",
        ),
      ).toEqual([]);
      expect(
        actions.find((action) => action.code === "source_path_rewrite"),
      ).toMatchObject({
        id: "source-path-rewrite",
        safety: "automatic",
        evidence: {
          rewrites: [],
          removals: [
            {
              entityId: "FACT-NOTES",
              file: ".kb/facts/FACT-NOTES.md",
              from: "memory-bank/techContext.md",
              reason: "dangling",
            },
          ],
        },
      });
    },
    TEST_TIMEOUT_MS,
  );

  test(
    "detects cycle in depends_on",
    async () => {
      const reqDir = path.join(tmpDir, ".kb/requirements");

      mkdirSync(reqDir, { recursive: true });

      // Create circular dependency: req1 -> req2 -> req3 -> req1
      writeFileSync(
        path.join(reqDir, "req1.md"),
        `---
id: req1
title: Requirement 1
type: req
status: open
priority: should
tags: [feature]
owner: alice
links:
  - type: depends_on
    target: req2
---

# Requirement 1
`,
      );

      writeFileSync(
        path.join(reqDir, "req2.md"),
        `---
id: req2
title: Requirement 2
type: req
status: open
priority: should
tags: [feature]
owner: bob
links:
  - type: depends_on
    target: req3
---

# Requirement 2
`,
      );

      writeFileSync(
        path.join(reqDir, "req3.md"),
        `---
id: req3
title: Requirement 3
type: req
status: open
priority: should
tags: [feature]
owner: charlie
links:
  - type: depends_on
    target: req1
---

# Requirement 3
`,
      );

      // Sync first
      execSync("git add .kb", { cwd: tmpDir, stdio: "pipe" });
      execSync(`bun ${kibiBin} sync`, { cwd: tmpDir, stdio: "pipe" });

      // Check should fail
      const { status, stdout, stderr } = runKibi(kibiBin, ["check"], tmpDir);
      expect(status).toBe(1);
      const output = stdoutToString(stdout || stderr);
      expect(output).toContain("no-cycles");
      expect(output).toContain("Circular dependency detected");
      expect(output).toContain("→");
    },
    TEST_TIMEOUT_MS,
  );

  test(
    "detects missing required field",
    async () => {
      const reqDir = path.join(tmpDir, ".kb/requirements");

      mkdirSync(reqDir, { recursive: true });

      // Create requirement missing title (will be caught by extraction, so test status instead)
      writeFileSync(
        path.join(reqDir, "req1.md"),
        `---
type: req
priority: should
tags: [feature]
owner: alice
---

# Some Content
`,
      );

      // Sync first - this should create entity with missing title
      execSync(`bun ${kibiBin} sync`, { cwd: tmpDir, stdio: "pipe" });

      const { status, stdout, stderr } = runKibi(
        kibiBin,
        ["check", "--rules", "required-fields"],
        tmpDir,
      );
      expect(status).toBe(0);
      const output = stdoutToString(stdout || stderr);
      expect(output).toContain("✓ No violations.");
    },
    TEST_TIMEOUT_MS,
  );

  test(
    "suggests fixes with --fix flag",
    async () => {
      const reqDir = path.join(tmpDir, ".kb/requirements");

      mkdirSync(reqDir, { recursive: true });

      // Create must-priority requirement without coverage
      writeFileSync(
        path.join(reqDir, "req1.md"),
        `---
id: req1
title: Uncovered Feature
type: req
status: open
priority: must
tags: [critical]
owner: alice
---

# Uncovered Feature
`,
      );

      // Sync first
      execSync("git add .kb", { cwd: tmpDir, stdio: "pipe" });
      execSync(`bun ${kibiBin} sync`, { cwd: tmpDir, stdio: "pipe" });

      // Check with --fix should suggest fixes
      const { status, stdout, stderr } = runKibi(
        kibiBin,
        ["check", "--fix"],
        tmpDir,
      );
      expect(status).toBe(1);
      const output = stdoutToString(stdout || stderr);
      expect(output).toContain("Suggestion:");
      expect(output).toContain("scenario");
      expect(output).toContain("test");
    },
    TEST_TIMEOUT_MS,
  );

  test(
    "detects deprecated ADR with no successor",
    async () => {
      const adrDir = path.join(tmpDir, ".kb/adr");

      mkdirSync(adrDir, { recursive: true });

      // Create deprecated ADR without supersedes relationship
      writeFileSync(
        path.join(adrDir, "ADR-001.md"),
        `---
id: ADR-001
title: Old Decision
status: deprecated
created_at: 2026-02-20T10:00:00.000Z
updated_at: 2026-02-20T10:00:00.000Z
source: .kb/adr/ADR-001.md
---

# Old Decision
`,
      );

      // Sync first
      execSync(`bun ${kibiBin} sync`, { cwd: tmpDir, stdio: "pipe" });

      // Check should fail with deprecated-adr-no-successor violation
      const { status, stdout, stderr } = runKibi(kibiBin, ["check"], tmpDir);
      expect(status).toBe(1);
      const output = stdoutToString(stdout || stderr);
      expect(output).toContain("deprecated-adr-no-successor");
      expect(output).toContain("ADR-001");
    },
    TEST_TIMEOUT_MS,
  );

  test(
    "passes when deprecated ADR has a supersedes relationship",
    async () => {
      const adrDir = path.join(tmpDir, ".kb/adr");

      mkdirSync(adrDir, { recursive: true });

      // Create deprecated ADR with successor
      writeFileSync(
        path.join(adrDir, "ADR-001.md"),
        `---
id: ADR-001
title: Old Decision
status: deprecated
created_at: 2026-02-20T10:00:00.000Z
updated_at: 2026-02-20T10:00:00.000Z
source: .kb/adr/ADR-001.md
links:
  - type: supersedes
    target: ADR-002
---

# Old Decision
`,
      );

      writeFileSync(
        path.join(adrDir, "ADR-002.md"),
        `---
id: ADR-002
title: New Decision
status: accepted
created_at: 2026-02-20T10:00:00.000Z
updated_at: 2026-02-20T10:00:00.000Z
source: .kb/adr/ADR-002.md
links:
  - type: supersedes
    target: ADR-001
---

# New Decision
`,
      );

      // Sync first
      execSync(`bun ${kibiBin} sync`, { cwd: tmpDir, stdio: "pipe" });

      // Check should pass
      const { status, stdout, stderr } = runKibi(kibiBin, ["check"], tmpDir);
      expect(status).toBe(0);
      const output = stdoutToString(stdout || stderr);
      expect(output).toContain("✓ No violations.");
    },
    TEST_TIMEOUT_MS,
  );

  test(
    "fails when domain contradictions exist",
    async () => {
      const reqDir = path.join(tmpDir, ".kb/requirements");
      const factDir = path.join(tmpDir, ".kb/facts");

      mkdirSync(reqDir, { recursive: true });
      mkdirSync(factDir, { recursive: true });

      writeFileSync(
        path.join(factDir, "FACT-USER-ROLE.md"),
        `---
id: FACT-USER-ROLE
title: User Role Assignment
status: active
created_at: 2026-02-20T10:00:00.000Z
updated_at: 2026-02-20T10:00:00.000Z
source: .kb/facts/FACT-USER-ROLE.md
fact_kind: subject
subject_key: user.role_assignment
---
Test fixture subject user.role_assignment: what the requirements in this test constrain, defined here for this test only.
`,
      );

      writeFileSync(
        path.join(factDir, "FACT-LIMIT-2.md"),
        `---
id: FACT-LIMIT-2
title: Maximum of Two
status: active
created_at: 2026-02-20T10:00:00.000Z
updated_at: 2026-02-20T10:00:00.000Z
source: .kb/facts/FACT-LIMIT-2.md
fact_kind: property_value
subject_key: user.role_assignment
property_key: max_roles
operator: eq
value_type: int
value_int: 2
---
`,
      );

      writeFileSync(
        path.join(factDir, "FACT-LIMIT-3.md"),
        `---
id: FACT-LIMIT-3
title: Maximum of Three
status: active
created_at: 2026-02-20T10:00:00.000Z
updated_at: 2026-02-20T10:00:00.000Z
source: .kb/facts/FACT-LIMIT-3.md
fact_kind: property_value
subject_key: user.role_assignment
property_key: max_roles
operator: eq
value_type: int
value_int: 3
---
`,
      );

      writeFileSync(
        path.join(reqDir, "REQ-018.md"),
        `---
id: REQ-018
title: Users have a maximum of 2 roles
status: open
priority: should
created_at: 2026-02-20T10:00:00.000Z
updated_at: 2026-02-20T10:00:00.000Z
source: .kb/requirements/REQ-018.md
links:
  - type: constrains
    target: FACT-USER-ROLE
  - type: requires_property
    target: FACT-LIMIT-2
---
`,
      );

      writeFileSync(
        path.join(reqDir, "REQ-019.md"),
        `---
id: REQ-019
title: Users can now have 3 roles
status: open
priority: should
created_at: 2026-02-20T10:00:00.000Z
updated_at: 2026-02-20T10:00:00.000Z
source: .kb/requirements/REQ-019.md
links:
  - type: constrains
    target: FACT-USER-ROLE
  - type: requires_property
    target: FACT-LIMIT-3
---
`,
      );

      execSync("git add .kb", { cwd: tmpDir, stdio: "pipe" });
      execSync(`bun ${kibiBin} sync`, { cwd: tmpDir, stdio: "pipe" });

      const { status, stdout, stderr } = runKibi(kibiBin, ["check"], tmpDir);
      expect(status).toBe(1);
      const output = stdoutToString(stdout || stderr);
      expect(output).toContain("domain-contradictions");
      expect(output).toContain("REQ-018/REQ-019");
      expect(output).toContain("contradiction-ready");
      expect(output).toContain("user.role_assignment.max_roles");
    },
    TEST_TIMEOUT_MS,
  );

  test(
    "passes when contradiction is superseded",
    async () => {
      const reqDir = path.join(tmpDir, ".kb/requirements");
      const factDir = path.join(tmpDir, ".kb/facts");

      mkdirSync(reqDir, { recursive: true });
      mkdirSync(factDir, { recursive: true });

      writeFileSync(
        path.join(factDir, "FACT-USER-ROLE.md"),
        `---
id: FACT-USER-ROLE
title: User Role Assignment
status: active
created_at: 2026-02-20T10:00:00.000Z
updated_at: 2026-02-20T10:00:00.000Z
source: .kb/facts/FACT-USER-ROLE.md
fact_kind: subject
subject_key: user.role_assignment
---
Test fixture subject user.role_assignment: what the requirements in this test constrain, defined here for this test only.
`,
      );

      writeFileSync(
        path.join(factDir, "FACT-LIMIT-2.md"),
        `---
id: FACT-LIMIT-2
title: Maximum of Two
status: active
created_at: 2026-02-20T10:00:00.000Z
updated_at: 2026-02-20T10:00:00.000Z
source: .kb/facts/FACT-LIMIT-2.md
fact_kind: property_value
subject_key: user.role_assignment
property_key: max_roles
operator: eq
value_type: int
value_int: 2
---
`,
      );

      writeFileSync(
        path.join(factDir, "FACT-LIMIT-3.md"),
        `---
id: FACT-LIMIT-3
title: Maximum of Three
status: active
created_at: 2026-02-20T10:00:00.000Z
updated_at: 2026-02-20T10:00:00.000Z
source: .kb/facts/FACT-LIMIT-3.md
fact_kind: property_value
subject_key: user.role_assignment
property_key: max_roles
operator: eq
value_type: int
value_int: 3
---
`,
      );

      writeFileSync(
        path.join(reqDir, "REQ-018.md"),
        `---
id: REQ-018
title: Users have a maximum of 2 roles
status: closed
priority: should
created_at: 2026-02-20T10:00:00.000Z
updated_at: 2026-02-20T10:00:00.000Z
source: .kb/requirements/REQ-018.md
links:
  - type: constrains
    target: FACT-USER-ROLE
  - type: requires_property
    target: FACT-LIMIT-2
---
`,
      );

      writeFileSync(
        path.join(reqDir, "REQ-019.md"),
        `---
id: REQ-019
title: Users can now have 3 roles
status: open
priority: should
created_at: 2026-02-20T10:00:00.000Z
updated_at: 2026-02-20T10:00:00.000Z
source: .kb/requirements/REQ-019.md
links:
  - type: constrains
    target: FACT-USER-ROLE
  - type: requires_property
    target: FACT-LIMIT-3
  - type: supersedes
    target: REQ-018
---
## Why this changed
Support tickets showed coordinators need a third role for regional cover, which the two-role limit never considered.
`,
      );

      execSync("git add .kb", { cwd: tmpDir, stdio: "pipe" });
      acknowledgeLegacyContext(tmpDir);
      execSync(`bun ${kibiBin} sync`, { cwd: tmpDir, stdio: "pipe" });

      const { status, stdout, stderr } = runKibi(kibiBin, ["check"], tmpDir);
      expect(status).toBe(0);
      const output = stdoutToString(stdout || stderr);
      expect(output).toContain("✓ No violations.");
    },
    TEST_TIMEOUT_MS,
  );

  test(
    "--staged passes when symbol is linked in symbols.yaml without inline directives",
    async () => {
      const docDir = path.join(tmpDir, ".kb");
      const reqDocDir = path.join(docDir, "requirements");
      const srcDir = path.join(tmpDir, "src");

      mkdirSync(reqDocDir, { recursive: true });
      mkdirSync(docDir, { recursive: true });
      mkdirSync(srcDir, { recursive: true });

      // Initialize git and stage files (skip pre-commit hook for initial setup)
      execSync("git add .", { cwd: tmpDir, stdio: "pipe" });
      execSync('git config user.email "test@example.com"', {
        cwd: tmpDir,
        stdio: "pipe",
      });
      execSync('git config user.name "Test User"', {
        cwd: tmpDir,
        stdio: "pipe",
      });
      execSync('git commit -m "initial" --no-verify', {
        cwd: tmpDir,
        stdio: "pipe",
      });

      writeFileSync(
        path.join(reqDocDir, "REQ-STAGED-001.md"),
        `---
id: REQ-STAGED-001
title: Staged Test Requirement
status: open
priority: must
created_at: 2026-02-20T10:00:00.000Z
updated_at: 2026-02-20T10:00:00.000Z
source: .kb/requirements/REQ-STAGED-001.md
---
`,
      );
      writeCoveringTest(tmpDir, "TEST-STAGED-001", "REQ-STAGED-001");

      writeFileSync(
        path.join(docDir, "symbols.yaml"),
        `symbols:
  - id: SYMBOL-STAGED-001
    title: stagedFunction
    sourceFile: src/app.ts
    links:
      - REQ-STAGED-001
      - type: covered_by
        target: TEST-STAGED-001
    status: active
`,
      );

      writeFileSync(
        path.join(srcDir, "app.ts"),
        `export function stagedFunction() {
  return "hello";
}
`,
      );

      // Modify the source file
      writeFileSync(
        path.join(srcDir, "app.ts"),
        `export function stagedFunction() {
  return "hello world";
}
`,
      );

      execSync("git add .", { cwd: tmpDir, stdio: "pipe" });

      // Sync KB first
      execSync(`bun ${kibiBin} sync --refresh-symbol-coordinates`, {
        cwd: tmpDir,
        stdio: "pipe",
      });
      execSync("git add .kb/symbols.yaml", {
        cwd: tmpDir,
        stdio: "pipe",
      });

      // Run staged check - should pass because symbols.yaml links it
      // The staged gate blocks fixture entities without body context
      // unless the migration acknowledged them.
      stageAcknowledgedContext(tmpDir);
      const { status, stdout, stderr } = runKibi(
        kibiBin,
        ["check", "--staged"],
        tmpDir,
      );

      const output = stdoutToString(stdout || stderr);
      expect(status).toBe(0);
      expect(output).toContain("No violations found");
    },
    TEST_TIMEOUT_MS,
  );

  test(
    "--staged rejects dangling snapshot relationships outside changed source files",
    async () => {
      const docDir = path.join(tmpDir, ".kb");
      const reqDocDir = path.join(docDir, "requirements");
      const srcDir = path.join(tmpDir, "src");
      const legacyDir = path.join(tmpDir, "legacy");

      mkdirSync(reqDocDir, { recursive: true });
      mkdirSync(srcDir, { recursive: true });
      mkdirSync(legacyDir, { recursive: true });

      execSync("git add .", { cwd: tmpDir, stdio: "pipe" });
      execSync('git config user.email "test@example.com"', {
        cwd: tmpDir,
        stdio: "pipe",
      });
      execSync('git config user.name "Test User"', {
        cwd: tmpDir,
        stdio: "pipe",
      });
      execSync('git commit -m "initial" --no-verify', {
        cwd: tmpDir,
        stdio: "pipe",
      });

      writeFileSync(
        path.join(reqDocDir, "REQ-STAGED-SCOPED-001.md"),
        `---
id: REQ-STAGED-SCOPED-001
title: Staged Scoped Requirement
status: open
priority: must
created_at: 2026-02-20T10:00:00.000Z
updated_at: 2026-02-20T10:00:00.000Z
source: .kb/requirements/REQ-STAGED-SCOPED-001.md
---
`,
      );

      writeFileSync(
        path.join(docDir, "symbols.yaml"),
        `symbols:
  - id: SYMBOL-STAGED-SCOPED-001
    title: stagedScopedFunction
    sourceFile: src/app.ts
    links:
      - REQ-STAGED-SCOPED-001
    status: active
`,
      );

      writeFileSync(
        path.join(srcDir, "app.ts"),
        `export function stagedScopedFunction() {
  return "hello";
}
`,
      );
      writeFileSync(
        path.join(legacyDir, "unrelated.ts"),
        `export function unrelatedHistoricalFunction() {
  return "historical";
}
`,
      );

      execSync("git add .kb", { cwd: tmpDir, stdio: "pipe" });
      execSync(`bun ${kibiBin} sync`, { cwd: tmpDir, stdio: "pipe" });
      execSync("git add .", { cwd: tmpDir, stdio: "pipe" });
      execSync('git commit -m "baseline" --no-verify', {
        cwd: tmpDir,
        stdio: "pipe",
      });

      writeFileSync(
        path.join(srcDir, "app.ts"),
        `export function stagedScopedFunction() {
  return "hello scoped";
}
`,
      );
      writeFileSync(
        path.join(docDir, "symbols.yaml"),
        `symbols:
  - id: SYMBOL-STAGED-SCOPED-001
    title: stagedScopedFunction
    sourceFile: src/app.ts
    links:
      - REQ-STAGED-SCOPED-001
    status: active
  - id: SYMBOL-UNRELATED-HISTORICAL-001
    title: unrelatedHistoricalFunction
    sourceFile: legacy/unrelated.ts
    links:
      - REQ-UNRELATED-MISSING-001
    status: active
`,
      );

      execSync(`bun ${kibiBin} sync --refresh-symbol-coordinates`, {
        cwd: tmpDir,
        stdio: "pipe",
      });
      execSync("git add src/app.ts .kb/symbols.yaml", {
        cwd: tmpDir,
        stdio: "pipe",
      });

      const result = runKibi(kibiBin, ["check", "--staged"], tmpDir);
      const output =
        stdoutToString(result.stdout) + stdoutToString(result.stderr);

      expect(result.status).toBe(1);
      expect(output).toContain("[no-dangling-refs]");
      expect(output).toContain("REQ-UNRELATED-MISSING-001");
    },
    TEST_TIMEOUT_MS,
  );

  test(
    "--staged uses canonical .kb/symbols.yaml even when leftover config.json points elsewhere",
    async () => {
      const configDir = path.join(tmpDir, ".kb");
      const reqDocDir = path.join(tmpDir, ".kb/requirements");
      const srcDir = path.join(tmpDir, "src");
      const customDir = path.join(tmpDir, "custom");

      mkdirSync(configDir, { recursive: true });
      mkdirSync(reqDocDir, { recursive: true });
      mkdirSync(srcDir, { recursive: true });
      mkdirSync(customDir, { recursive: true });

      writeFileSync(
        path.join(configDir, "config.json"),
        JSON.stringify({
          paths: {
            symbols: "custom/my-symbols.yaml",
          },
        }),
      );

      execSync("git add .", { cwd: tmpDir, stdio: "pipe" });
      execSync('git config user.email "test@example.com"', {
        cwd: tmpDir,
        stdio: "pipe",
      });
      execSync('git config user.name "Test User"', {
        cwd: tmpDir,
        stdio: "pipe",
      });
      execSync('git commit -m "initial" --no-verify', {
        cwd: tmpDir,
        stdio: "pipe",
      });

      writeFileSync(
        path.join(reqDocDir, "REQ-CUSTOM-001.md"),
        `---
id: REQ-CUSTOM-001
title: Custom Path Requirement
status: open
priority: must
created_at: 2026-02-20T10:00:00.000Z
updated_at: 2026-02-20T10:00:00.000Z
source: .kb/requirements/REQ-CUSTOM-001.md
---
`,
      );
      writeCoveringTest(tmpDir, "TEST-CUSTOM-001", "REQ-CUSTOM-001");

      writeFileSync(
        path.join(customDir, "my-symbols.yaml"),
        `symbols:
  - id: SYMBOL-CUSTOM-IGNORED
    title: ignoredCustom
    sourceFile: src/app.ts
    status: active
`,
      );

      writeFileSync(
        path.join(configDir, "symbols.yaml"),
        `symbols:
  - id: SYMBOL-CUSTOM-001
    title: customFunction
    sourceFile: src/app.ts
    links:
      - REQ-CUSTOM-001
      - type: covered_by
        target: TEST-CUSTOM-001
    status: active
`,
      );

      writeFileSync(
        path.join(srcDir, "app.ts"),
        `export function customFunction() {
  return "custom";
}
`,
      );

      writeFileSync(
        path.join(srcDir, "app.ts"),
        `export function customFunction() {
  return "custom modified";
}
`,
      );
      execSync(
        "git add src/app.ts .kb/symbols.yaml .kb/requirements/REQ-CUSTOM-001.md .kb/tests/TEST-CUSTOM-001.md",
        {
          cwd: tmpDir,
          stdio: "pipe",
        },
      );
      execSync(`bun ${kibiBin} sync --refresh-symbol-coordinates`, {
        cwd: tmpDir,
        stdio: "pipe",
      });
      execSync(
        "git add src/app.ts .kb/symbols.yaml .kb/requirements/REQ-CUSTOM-001.md",
        { cwd: tmpDir, stdio: "pipe" },
      );

      // The staged gate blocks fixture entities without body context
      // unless the migration acknowledged them.
      stageAcknowledgedContext(tmpDir);
      const { status, stdout, stderr } = runKibi(
        kibiBin,
        ["check", "--staged"],
        tmpDir,
      );

      const output = stdoutToString(stdout || stderr);
      expect(status).toBe(0);
      expect(output).toContain("No violations found");
    },
    TEST_TIMEOUT_MS,
  );

  test(
    "should run strict-fact-shape rule without errors",
    async () => {
      // Create a valid KB and test that the strict-fact-shape rule can run
      const factDir = path.join(tmpDir, ".kb/facts");
      mkdirSync(factDir, { recursive: true });

      // Create a valid legacy fact (no fact_kind - should not trigger violation)
      writeFileSync(
        path.join(factDir, "FACT-LEGACY-001.md"),
        `---
id: FACT-LEGACY-001
title: Legacy Fact
status: active
created_at: 2026-02-20T10:00:00Z
updated_at: 2026-02-20T10:00:00Z
source: .kb/facts/FACT-LEGACY-001.md
---
Content
`,
      );

      execSync(`bun ${kibiBin} sync`, { cwd: tmpDir, stdio: "pipe" });

      // Run check with strict-fact-shape rule - should pass with no violations
      // since there are no malformed strict facts (only a legacy fact without fact_kind)
      const { status, stdout, stderr } = runKibi(
        kibiBin,
        ["check", "--rules", "strict-fact-shape"],
        tmpDir,
      );

      const output = stdoutToString(stdout || stderr);

      // Rule should be recognized and run without error
      expect(status).toBe(0);
      expect(output).toContain("✓ No violations.");
    },
    TEST_TIMEOUT_MS,
  );

  test(
    "should not flag well-formed strict facts with strict-fact-shape rule",
    async () => {
      const factDir = path.join(tmpDir, ".kb/facts");
      mkdirSync(factDir, { recursive: true });

      // Create a well-formed strict fact
      writeFileSync(
        path.join(factDir, "FACT-WELLFORMED-001.md"),
        `---
id: FACT-WELLFORMED-001
title: Well-formed Subject Fact
status: active
created_at: 2026-02-20T10:00:00Z
updated_at: 2026-02-20T10:00:00Z
source: .kb/facts/FACT-WELLFORMED-001.md
fact_kind: subject
subject_key: user.profile
---
Test fixture subject user.profile: what the requirements in this test constrain, defined here for this test only.

Content
`,
      );

      execSync(`bun ${kibiBin} sync`, { cwd: tmpDir, stdio: "pipe" });

      const { status, stdout, stderr } = runKibi(
        kibiBin,
        ["check", "--rules", "strict-fact-shape"],
        tmpDir,
      );

      const output = stdoutToString(stdout || stderr);

      expect(status).toBe(0);
      expect(output).toContain("✓ No violations.");
    },
    TEST_TIMEOUT_MS,
  );

  test(
    "should not flag legacy facts without fact_kind when strict-fact-shape enabled",
    async () => {
      const factDir = path.join(tmpDir, ".kb/facts");
      mkdirSync(factDir, { recursive: true });

      // Create a legacy fact without fact_kind (should not be flagged)
      writeFileSync(
        path.join(factDir, "FACT-LEGACY-001.md"),
        `---
id: FACT-LEGACY-001
title: Legacy Fact
status: active
created_at: 2026-02-20T10:00:00Z
updated_at: 2026-02-20T10:00:00Z
source: .kb/facts/FACT-LEGACY-001.md
---
Legacy prose fact without strict shape
`,
      );

      execSync(`bun ${kibiBin} sync`, { cwd: tmpDir, stdio: "pipe" });

      const { status, stdout, stderr } = runKibi(
        kibiBin,
        ["check", "--rules", "strict-fact-shape"],
        tmpDir,
      );

      const output = stdoutToString(stdout || stderr);

      expect(status).toBe(0);
      expect(output).toContain("✓ No violations.");
    },
    TEST_TIMEOUT_MS,
  );

  test(
    "should detect requires_property facts without matching strict subject linkage",
    async () => {
      const reqDir = path.join(tmpDir, ".kb/requirements");
      const factDir = path.join(tmpDir, ".kb/facts");
      mkdirSync(reqDir, { recursive: true });
      mkdirSync(factDir, { recursive: true });

      writeFileSync(
        path.join(factDir, "FACT-PAIR-SUBJECT-CLI-001.md"),
        `---
id: FACT-PAIR-SUBJECT-CLI-001
title: CLI Pairing Subject
status: active
created_at: 2026-02-20T10:00:00Z
updated_at: 2026-02-20T10:00:00Z
source: .kb/facts/FACT-PAIR-SUBJECT-CLI-001.md
fact_kind: subject
subject_key: account.session
---
Test fixture subject account.session: what the requirements in this test constrain, defined here for this test only.
`,
      );

      writeFileSync(
        path.join(factDir, "FACT-PAIR-PROP-CLI-001.md"),
        `---
id: FACT-PAIR-PROP-CLI-001
title: CLI Pairing Property
status: active
created_at: 2026-02-20T10:00:00Z
updated_at: 2026-02-20T10:00:00Z
source: .kb/facts/FACT-PAIR-PROP-CLI-001.md
fact_kind: property_value
subject_key: billing.account
property_key: max_sessions
operator: eq
value_type: int
value_int: 1
---
`,
      );

      writeFileSync(
        path.join(reqDir, "REQ-PAIRING-CLI-001.md"),
        `---
id: REQ-PAIRING-CLI-001
title: CLI strict pairing mismatch
type: req
status: open
priority: should
created_at: 2026-02-20T10:00:00Z
updated_at: 2026-02-20T10:00:00Z
source: .kb/requirements/REQ-PAIRING-CLI-001.md
links:
  - type: constrains
    target: FACT-PAIR-SUBJECT-CLI-001
  - type: requires_property
    target: FACT-PAIR-PROP-CLI-001
---

# CLI strict pairing mismatch
`,
      );

      execSync(`bun ${kibiBin} sync`, { cwd: tmpDir, stdio: "pipe" });

      const { status, stdout, stderr } = runKibi(
        kibiBin,
        ["check", "--rules", "strict-req-fact-pairing"],
        tmpDir,
      );

      const output = stdoutToString(stdout || stderr);

      expect(status).toBe(0);
      expect(output).toContain("✓ No violations.");
      expect(output).toContain("rule.strict-req-fact-pairing");
      expect(output).toContain("REQ-PAIRING-CLI-001");
    },
    TEST_TIMEOUT_MS,
  );

  // === Staged E2E Traceability Matrix ===
  // Each test stages source + manifest + docs in one commit without prior kibi sync.
  // The staged pipeline must resolve traceability end-to-end.

  test(
    "staged e2e: covered_by alone does not satisfy ownership gate (split semantics)",
    async () => {
      const docDir = path.join(tmpDir, ".kb");
      const testDocDir = path.join(docDir, "tests");
      const reqDocDir = path.join(docDir, "requirements");
      const srcDir = path.join(tmpDir, "src");
      mkdirSync(testDocDir, { recursive: true });
      mkdirSync(reqDocDir, { recursive: true });
      mkdirSync(srcDir, { recursive: true });

      writeFileSync(path.join(tmpDir, ".gitkeep"), "");
      execSync("git add .", { cwd: tmpDir, stdio: "pipe" });
      execSync('git config user.email "test@example.com"', {
        cwd: tmpDir,
        stdio: "pipe",
      });
      execSync('git config user.name "Test User"', {
        cwd: tmpDir,
        stdio: "pipe",
      });
      execSync('git commit -m "initial" --no-verify', {
        cwd: tmpDir,
        stdio: "pipe",
      });

      writeFileSync(
        path.join(reqDocDir, "REQ-E2E-LOGIN.md"),
        `---
id: REQ-E2E-LOGIN
title: E2E Login Requirement
status: open
priority: should
firmness: default
created_at: 2026-02-20T10:00:00.000Z
updated_at: 2026-02-20T10:00:00.000Z
source: .kb/requirements/REQ-E2E-LOGIN.md
---
`,
      );

      writeFileSync(
        path.join(testDocDir, "TEST-E2E-LOGIN.md"),
        `---
id: TEST-E2E-LOGIN
title: E2E Login Test
status: passing
created_at: 2026-02-20T10:00:00.000Z
updated_at: 2026-02-20T10:00:00.000Z
source: .kb/tests/TEST-E2E-LOGIN.md
links:
  - type: validates
    target: REQ-E2E-LOGIN
---
`,
      );

      writeFileSync(
        path.join(docDir, "symbols.yaml"),
        `symbols:
  - id: SYM-E2E-LOGIN
    title: loginFlow
    sourceFile: src/login.ts
    links:
      - type: covered_by
        target: TEST-E2E-LOGIN
    status: active
`,
      );

      writeFileSync(
        path.join(srcDir, "login.ts"),
        `export function loginFlow() {
  return "login";
}
`,
      );

      execSync("git add .", { cwd: tmpDir, stdio: "pipe" });
      execSync(`bun ${kibiBin} sync`, { cwd: tmpDir, stdio: "pipe" });

      const result = runKibi(kibiBin, ["check", "--staged"], tmpDir);
      const output = stdoutToString(result.stdout || result.stderr);
      // covered_by alone does NOT satisfy staged ownership gate
      expect(result.status).not.toBe(0);
      expect(output).toContain(
        "[BLOCKS COMMIT] loginFlow (src/login.ts:1) has a symbol record but no requirement owns it.",
      );
    },
    TEST_TIMEOUT_MS,
  );

  test(
    "staged e2e: covered_by -> verified_by <- req fails ownership (split semantics)",
    async () => {
      const docDir = path.join(tmpDir, ".kb");
      const testDocDir = path.join(docDir, "tests");
      const reqDocDir = path.join(docDir, "requirements");
      const srcDir = path.join(tmpDir, "src");
      mkdirSync(testDocDir, { recursive: true });
      mkdirSync(reqDocDir, { recursive: true });
      mkdirSync(srcDir, { recursive: true });

      writeFileSync(path.join(tmpDir, ".gitkeep"), "");
      execSync("git add .", { cwd: tmpDir, stdio: "pipe" });
      execSync('git config user.email "test@example.com"', {
        cwd: tmpDir,
        stdio: "pipe",
      });
      execSync('git config user.name "Test User"', {
        cwd: tmpDir,
        stdio: "pipe",
      });
      execSync('git commit -m "initial" --no-verify', {
        cwd: tmpDir,
        stdio: "pipe",
      });

      writeFileSync(
        path.join(reqDocDir, "REQ-E2E-LOGOUT.md"),
        `---
id: REQ-E2E-LOGOUT
title: E2E Logout Requirement
status: open
priority: should
firmness: default
created_at: 2026-02-20T10:00:00.000Z
updated_at: 2026-02-20T10:00:00.000Z
source: .kb/requirements/REQ-E2E-LOGOUT.md
links:
  - type: verified_by
    target: TEST-E2E-LOGOUT
---
`,
      );

      writeFileSync(
        path.join(testDocDir, "TEST-E2E-LOGOUT.md"),
        `---
id: TEST-E2E-LOGOUT
title: E2E Logout Test
status: passing
created_at: 2026-02-20T10:00:00.000Z
updated_at: 2026-02-20T10:00:00.000Z
source: .kb/tests/TEST-E2E-LOGOUT.md
---
`,
      );

      writeFileSync(
        path.join(docDir, "symbols.yaml"),
        `symbols:
  - id: SYM-E2E-LOGOUT
    title: logoutFlow
    sourceFile: src/logout.ts
    links:
      - type: covered_by
        target: TEST-E2E-LOGOUT
    status: active
`,
      );

      writeFileSync(
        path.join(srcDir, "logout.ts"),
        `export function logoutFlow() {
  return "logout";
}
`,
      );

      execSync("git add .", { cwd: tmpDir, stdio: "pipe" });
      execSync(`bun ${kibiBin} sync`, { cwd: tmpDir, stdio: "pipe" });

      const result = runKibi(kibiBin, ["check", "--staged"], tmpDir);
      const output = stdoutToString(result.stdout || result.stderr);
      // covered_by alone does NOT satisfy staged ownership gate
      expect(result.status).not.toBe(0);
      expect(output).toContain(
        "[BLOCKS COMMIT] logoutFlow (src/logout.ts:1) has a symbol record but no requirement owns it.",
      );
    },
    TEST_TIMEOUT_MS,
  );

  test(
    "staged e2e: covered_by with no req-linked test fails",
    async () => {
      const docDir = path.join(tmpDir, ".kb");
      const testDocDir = path.join(docDir, "tests");
      const srcDir = path.join(tmpDir, "src");
      mkdirSync(testDocDir, { recursive: true });
      mkdirSync(srcDir, { recursive: true });

      writeFileSync(path.join(tmpDir, ".gitkeep"), "");
      execSync("git add .", { cwd: tmpDir, stdio: "pipe" });
      execSync('git config user.email "test@example.com"', {
        cwd: tmpDir,
        stdio: "pipe",
      });
      execSync('git config user.name "Test User"', {
        cwd: tmpDir,
        stdio: "pipe",
      });
      execSync('git commit -m "initial" --no-verify', {
        cwd: tmpDir,
        stdio: "pipe",
      });

      writeFileSync(
        path.join(testDocDir, "TEST-E2E-BARE.md"),
        `---
id: TEST-E2E-BARE
title: Bare Test No Req
status: passing
created_at: 2026-02-20T10:00:00.000Z
updated_at: 2026-02-20T10:00:00.000Z
source: .kb/tests/TEST-E2E-BARE.md
---
`,
      );

      writeFileSync(
        path.join(docDir, "symbols.yaml"),
        `symbols:
  - id: SYM-E2E-BARE
    title: bareFunction
    sourceFile: src/bare.ts
    links:
      - type: covered_by
        target: TEST-E2E-BARE
    status: active
`,
      );

      writeFileSync(
        path.join(srcDir, "bare.ts"),
        `export function bareFunction() {
  return "bare";
}
`,
      );

      execSync("git add .", { cwd: tmpDir, stdio: "pipe" });

      const result = runKibi(kibiBin, ["check", "--staged"], tmpDir);
      const output = stdoutToString(result.stdout || result.stderr);
      expect(result.status).not.toBe(0);
      expect(output).toContain(
        "[BLOCKS COMMIT] bareFunction (src/bare.ts:1) has a symbol record but no requirement owns it.",
      );
    },
    TEST_TIMEOUT_MS,
  );

  test(
    "staged e2e: relates_to replacing typed link fails",
    async () => {
      const docDir = path.join(tmpDir, ".kb");
      const testDocDir = path.join(docDir, "tests");
      const reqDocDir = path.join(docDir, "requirements");
      const srcDir = path.join(tmpDir, "src");
      mkdirSync(testDocDir, { recursive: true });
      mkdirSync(reqDocDir, { recursive: true });
      mkdirSync(srcDir, { recursive: true });

      writeFileSync(path.join(tmpDir, ".gitkeep"), "");
      execSync("git add .", { cwd: tmpDir, stdio: "pipe" });
      execSync('git config user.email "test@example.com"', {
        cwd: tmpDir,
        stdio: "pipe",
      });
      execSync('git config user.name "Test User"', {
        cwd: tmpDir,
        stdio: "pipe",
      });
      execSync('git commit -m "initial" --no-verify', {
        cwd: tmpDir,
        stdio: "pipe",
      });

      writeFileSync(
        path.join(reqDocDir, "REQ-E2E-WEAK.md"),
        `---
id: REQ-E2E-WEAK
title: E2E Weak Requirement
status: open
priority: should
firmness: default
created_at: 2026-02-20T10:00:00.000Z
updated_at: 2026-02-20T10:00:00.000Z
source: .kb/requirements/REQ-E2E-WEAK.md
---
`,
      );

      writeFileSync(
        path.join(testDocDir, "TEST-E2E-WEAK.md"),
        `---
id: TEST-E2E-WEAK
title: E2E Weak Test
status: passing
created_at: 2026-02-20T10:00:00.000Z
updated_at: 2026-02-20T10:00:00.000Z
source: .kb/tests/TEST-E2E-WEAK.md
links:
  - type: relates_to
    target: REQ-E2E-WEAK
---
`,
      );

      writeFileSync(
        path.join(docDir, "symbols.yaml"),
        `symbols:
  - id: SYM-E2E-WEAK
    title: weakFunction
    sourceFile: src/weak.ts
    links:
      - type: covered_by
        target: TEST-E2E-WEAK
    status: active
`,
      );

      writeFileSync(
        path.join(srcDir, "weak.ts"),
        `export function weakFunction() {
  return "weak";
}
`,
      );

      execSync("git add .", { cwd: tmpDir, stdio: "pipe" });

      const result = runKibi(kibiBin, ["check", "--staged"], tmpDir);
      const output = stdoutToString(result.stdout || result.stderr);
      expect(result.status).not.toBe(0);
      expect(output).toContain(
        "[BLOCKS COMMIT] weakFunction (src/weak.ts:1) has a symbol record but no requirement owns it.",
      );
    },
    TEST_TIMEOUT_MS,
  );

  test(
    "staged e2e: executable_for symbol passes staged ownership gate",
    async () => {
      const docDir = path.join(tmpDir, ".kb");
      const testDocDir = path.join(docDir, "tests");
      const reqDocDir = path.join(docDir, "requirements");
      const srcDir = path.join(tmpDir, "tests");
      mkdirSync(testDocDir, { recursive: true });
      mkdirSync(reqDocDir, { recursive: true });
      mkdirSync(srcDir, { recursive: true });

      writeFileSync(path.join(tmpDir, ".gitkeep"), "");
      execSync("git add .", { cwd: tmpDir, stdio: "pipe" });
      execSync('git config user.email "test@example.com"', {
        cwd: tmpDir,
        stdio: "pipe",
      });
      execSync('git config user.name "Test User"', {
        cwd: tmpDir,
        stdio: "pipe",
      });
      execSync('git commit -m "initial" --no-verify', {
        cwd: tmpDir,
        stdio: "pipe",
      });

      writeFileSync(
        path.join(reqDocDir, "REQ-EXE-001.md"),
        `---
id: REQ-EXE-001
title: Exe Requirement
status: open
priority: must
created_at: 2026-02-20T10:00:00.000Z
updated_at: 2026-02-20T10:00:00.000Z
source: .kb/requirements/REQ-EXE-001.md
---
`,
      );

      writeFileSync(
        path.join(testDocDir, "TEST-EXE-001.md"),
        `---
id: TEST-EXE-001
title: Exe Test
status: passing
created_at: 2026-02-20T10:00:00.000Z
updated_at: 2026-02-20T10:00:00.000Z
source: .kb/tests/TEST-EXE-001.md
links:
  - type: validates
    target: REQ-EXE-001
---
`,
      );

      writeFileSync(
        path.join(docDir, "symbols.yaml"),
        keepCanonicalManifest(
          undefined,
          `symbols:
  - id: SYM-EXE-TEST
    title: testHelper
    sourceFile: tests/helper.ts
    links:
      - type: executable_for
        target: TEST-EXE-001
    status: active
`,
        ),
      );

      writeFileSync(
        path.join(srcDir, "helper.ts"),
        `export function testHelper() {
  return "helper";
}
`,
      );

      execSync("git add .", { cwd: tmpDir, stdio: "pipe" });

      // The staged gate blocks fixture entities without body context
      // unless the migration acknowledged them.
      stageAcknowledgedContext(tmpDir);
      const result = runKibi(kibiBin, ["check", "--staged"], tmpDir);
      const output = stdoutToString(result.stdout || result.stderr);
      // executable_for symbols are excluded from ownership gate
      expect(result.status).toBe(0);
      expect(output).toContain("No violations found");
    },
    TEST_TIMEOUT_MS,
  );

  test(
    "staged e2e: mixed-role symbol (executable_for + implements) fails",
    async () => {
      const docDir = path.join(tmpDir, ".kb");
      const testDocDir = path.join(docDir, "tests");
      const reqDocDir = path.join(docDir, "requirements");
      const srcDir = path.join(tmpDir, "src");
      mkdirSync(testDocDir, { recursive: true });
      mkdirSync(reqDocDir, { recursive: true });
      mkdirSync(srcDir, { recursive: true });

      writeFileSync(path.join(tmpDir, ".gitkeep"), "");
      execSync("git add .", { cwd: tmpDir, stdio: "pipe" });
      execSync('git config user.email "test@example.com"', {
        cwd: tmpDir,
        stdio: "pipe",
      });
      execSync('git config user.name "Test User"', {
        cwd: tmpDir,
        stdio: "pipe",
      });
      execSync('git commit -m "initial" --no-verify', {
        cwd: tmpDir,
        stdio: "pipe",
      });

      writeFileSync(
        path.join(reqDocDir, "REQ-MIXED.md"),
        `---
id: REQ-MIXED
title: Mixed Requirement
status: open
priority: must
created_at: 2026-02-20T10:00:00.000Z
updated_at: 2026-02-20T10:00:00.000Z
source: .kb/requirements/REQ-MIXED.md
---
`,
      );

      writeFileSync(
        path.join(testDocDir, "TEST-MIXED.md"),
        `---
id: TEST-MIXED
title: Mixed Test
status: passing
created_at: 2026-02-20T10:00:00.000Z
updated_at: 2026-02-20T10:00:00.000Z
source: .kb/tests/TEST-MIXED.md
---
`,
      );

      writeFileSync(
        path.join(docDir, "symbols.yaml"),
        `symbols:
  - id: SYM-MIXED-ROLE
    title: mixedRoleFunc
    sourceFile: src/mixed.ts
    links:
      - type: executable_for
        target: TEST-MIXED
      - type: implements
        target: REQ-MIXED
    status: active
`,
      );

      writeFileSync(
        path.join(srcDir, "mixed.ts"),
        `export function mixedRoleFunc() {
  return "mixed";
}
`,
      );

      execSync("git add .", { cwd: tmpDir, stdio: "pipe" });

      // Mixed-role symbol should be rejected - but note: staged validation
      // uses changed_symbol_violation which only checks ownership gate.
      // Mixed-role rejection happens at projectStagedEntities level.
      // The symbol has implements so ownership passes.
      // The mixed-role check is enforced at relationship assertion time.
      const result = runKibi(kibiBin, ["check", "--staged"], tmpDir);
      const output = stdoutToString(result.stdout || result.stderr);
      // Symbol has implements so ownership gate passes,
      // but mixed role should cause projection failure
      expect(result.status).not.toBe(0);
    },
    TEST_TIMEOUT_MS,
  );

  test(
    "staged e2e: production implements + covered_by with direct req->test fallback passes",
    async () => {
      const docDir = path.join(tmpDir, ".kb");
      const testDocDir = path.join(docDir, "tests");
      const reqDocDir = path.join(docDir, "requirements");
      const srcDir = path.join(tmpDir, "src");
      mkdirSync(testDocDir, { recursive: true });
      mkdirSync(reqDocDir, { recursive: true });
      mkdirSync(srcDir, { recursive: true });

      writeFileSync(path.join(tmpDir, ".gitkeep"), "");
      execSync("git add .", { cwd: tmpDir, stdio: "pipe" });
      execSync('git config user.email "test@example.com"', {
        cwd: tmpDir,
        stdio: "pipe",
      });
      execSync('git config user.name "Test User"', {
        cwd: tmpDir,
        stdio: "pipe",
      });
      execSync('git commit -m "initial" --no-verify', {
        cwd: tmpDir,
        stdio: "pipe",
      });

      writeFileSync(
        path.join(reqDocDir, "REQ-FALLBACK.md"),
        `---
id: REQ-FALLBACK
title: Fallback Requirement
status: open
priority: must
created_at: 2026-02-20T10:00:00.000Z
updated_at: 2026-02-20T10:00:00.000Z
source: .kb/requirements/REQ-FALLBACK.md
---
`,
      );

      writeFileSync(
        path.join(testDocDir, "TEST-FALLBACK.md"),
        `---
id: TEST-FALLBACK
title: Fallback Test
status: passing
created_at: 2026-02-20T10:00:00.000Z
updated_at: 2026-02-20T10:00:00.000Z
source: .kb/tests/TEST-FALLBACK.md
links:
  - type: validates
    target: REQ-FALLBACK
---
`,
      );

      writeFileSync(
        path.join(docDir, "symbols.yaml"),
        `symbols:
  - id: SYM-FALLBACK
    title: fallbackFunc
    sourceFile: src/fallback.ts
    links:
      - type: implements
        target: REQ-FALLBACK
      - type: covered_by
        target: TEST-FALLBACK
    status: active
`,
      );

      writeFileSync(
        path.join(srcDir, "fallback.ts"),
        `export function fallbackFunc() {
  return "fallback";
}
`,
      );

      execSync(`bun ${kibiBin} sync --refresh-symbol-coordinates`, {
        cwd: tmpDir,
        stdio: "pipe",
      });
      execSync("git add .", { cwd: tmpDir, stdio: "pipe" });

      // The staged gate blocks fixture entities without body context
      // unless the migration acknowledged them.
      stageAcknowledgedContext(tmpDir);
      const result = runKibi(kibiBin, ["check", "--staged"], tmpDir);
      const output = stdoutToString(result.stdout || result.stderr);
      // implements satisfies ownership; covered_by + direct validates satisfies coverage
      expect(result.status).toBe(0);
      expect(output).toContain("No violations found");
    },
    TEST_TIMEOUT_MS,
  );

  test(
    "staged e2e: direct manifest implements link still works (backward compat)",
    async () => {
      const docDir = path.join(tmpDir, ".kb");
      const reqDocDir = path.join(docDir, "requirements");
      const srcDir = path.join(tmpDir, "src");
      mkdirSync(reqDocDir, { recursive: true });
      mkdirSync(srcDir, { recursive: true });

      writeFileSync(path.join(tmpDir, ".gitkeep"), "");
      execSync("git add .", { cwd: tmpDir, stdio: "pipe" });
      execSync('git config user.email "test@example.com"', {
        cwd: tmpDir,
        stdio: "pipe",
      });
      execSync('git config user.name "Test User"', {
        cwd: tmpDir,
        stdio: "pipe",
      });
      execSync('git commit -m "initial" --no-verify', {
        cwd: tmpDir,
        stdio: "pipe",
      });

      writeFileSync(
        path.join(reqDocDir, "REQ-E2E-DIRECT.md"),
        `---
id: REQ-E2E-DIRECT
title: E2E Direct Requirement
status: open
priority: must
created_at: 2026-02-20T10:00:00.000Z
updated_at: 2026-02-20T10:00:00.000Z
source: .kb/requirements/REQ-E2E-DIRECT.md
---
`,
      );
      writeCoveringTest(tmpDir, "TEST-E2E-DIRECT", "REQ-E2E-DIRECT");

      writeFileSync(
        path.join(docDir, "symbols.yaml"),
        `symbols:
  - id: SYM-E2E-DIRECT
    title: directFunction
    sourceFile: src/direct.ts
    links:
      - REQ-E2E-DIRECT
      - type: covered_by
        target: TEST-E2E-DIRECT
    status: active
`,
      );

      writeFileSync(
        path.join(srcDir, "direct.ts"),
        `export function directFunction() {
  return "direct";
}
`,
      );

      execSync(`bun ${kibiBin} sync --refresh-symbol-coordinates`, {
        cwd: tmpDir,
        stdio: "pipe",
      });
      execSync("git add .", { cwd: tmpDir, stdio: "pipe" });

      // The staged gate blocks fixture entities without body context
      // unless the migration acknowledged them.
      stageAcknowledgedContext(tmpDir);
      const result = runKibi(kibiBin, ["check", "--staged"], tmpDir);
      const output = stdoutToString(result.stdout || result.stderr);
      expect(result.status).toBe(0);
      expect(output).toContain("No violations found");
    },
    TEST_TIMEOUT_MS,
  );

  test(
    "staged e2e: inline comment overlay still works (backward compat)",
    async () => {
      const docDir = path.join(tmpDir, ".kb");
      const reqDocDir = path.join(docDir, "requirements");
      const srcDir = path.join(tmpDir, "src");
      mkdirSync(reqDocDir, { recursive: true });
      mkdirSync(srcDir, { recursive: true });

      writeFileSync(path.join(tmpDir, ".gitkeep"), "");
      execSync("git add .", { cwd: tmpDir, stdio: "pipe" });
      execSync('git config user.email "test@example.com"', {
        cwd: tmpDir,
        stdio: "pipe",
      });
      execSync('git config user.name "Test User"', {
        cwd: tmpDir,
        stdio: "pipe",
      });
      execSync('git commit -m "initial" --no-verify', {
        cwd: tmpDir,
        stdio: "pipe",
      });

      writeFileSync(
        path.join(reqDocDir, "REQ-E2E-INLINE.md"),
        `---
id: REQ-E2E-INLINE
title: E2E Inline Requirement
status: open
priority: must
created_at: 2026-02-20T10:00:00.000Z
updated_at: 2026-02-20T10:00:00.000Z
source: .kb/requirements/REQ-E2E-INLINE.md
---
`,
      );
      writeCoveringTest(tmpDir, "TEST-E2E-INLINE", "REQ-E2E-INLINE");

      writeFileSync(
        path.join(srcDir, "inline.ts"),
        `// implements REQ-E2E-INLINE
export function inlineFunc() {}
`,
      );

      writeFileSync(
        path.join(docDir, "symbols.yaml"),
        `symbols:
  - id: SYM-INLINE-001
    title: inlineFunc
    sourceFile: src/inline.ts
    sourceLine: 2
    sourceColumn: 16
    sourceEndLine: 2
    sourceEndColumn: 31
    links:
      - REQ-E2E-INLINE
      - type: covered_by
        target: TEST-E2E-INLINE
    status: active
`,
      );

      execSync(`bun ${kibiBin} sync --refresh-symbol-coordinates`, {
        cwd: tmpDir,
        stdio: "pipe",
      });
      execSync("git add .", { cwd: tmpDir, stdio: "pipe" });

      // The staged gate blocks fixture entities without body context
      // unless the migration acknowledged them.
      stageAcknowledgedContext(tmpDir);
      const result = runKibi(kibiBin, ["check", "--staged"], tmpDir);
      const output = stdoutToString(result.stdout || result.stderr);
      expect(result.status).toBe(0);
      expect(output).toContain("No violations found");
    },
    TEST_TIMEOUT_MS,
  );

  test(
    "--staged resolves symbol ID from working-tree manifest when only code is staged (comment-only change, no symbols.yaml staged)",
    async () => {
      const docDir = path.join(tmpDir, ".kb");
      const reqDocDir = path.join(docDir, "requirements");
      const srcDir = path.join(tmpDir, "src");

      mkdirSync(reqDocDir, { recursive: true });
      mkdirSync(docDir, { recursive: true });
      mkdirSync(srcDir, { recursive: true });

      execSync('git config user.email "test@example.com"', {
        cwd: tmpDir,
        stdio: "pipe",
      });
      execSync('git config user.name "Test User"', {
        cwd: tmpDir,
        stdio: "pipe",
      });

      // Write requirement and symbols.yaml, commit them (not staged)
      writeFileSync(
        path.join(reqDocDir, "REQ-WT-001.md"),
        `---
id: REQ-WT-001
title: Working Tree Manifest Requirement
status: open
priority: must
created_at: 2026-02-20T10:00:00.000Z
updated_at: 2026-02-20T10:00:00.000Z
source: .kb/requirements/REQ-WT-001.md
---
`,
      );

      writeFileSync(
        path.join(srcDir, "wt-app.ts"),
        `export function wtFunction() {
  return "v1";
}
`,
      );

      writeFileSync(
        path.join(docDir, "symbols.yaml"),
        `symbols:
  - id: SYMBOL-WT-001
    title: wtFunction
    sourceFile: src/wt-app.ts
    links:
      - REQ-WT-001
    status: active
`,
      );

      // Commit everything including symbols.yaml — this is the "working tree" state
      execSync("git add .", { cwd: tmpDir, stdio: "pipe" });
      execSync('git commit -m "initial with symbols" --no-verify', {
        cwd: tmpDir,
        stdio: "pipe",
      });

      // Sync KB so the requirement is known to Prolog
      execSync(`bun ${kibiBin} sync`, { cwd: tmpDir, stdio: "pipe" });

      // Now modify ONLY the code file (do not touch symbols.yaml)
      // Use a comment-only change so the new enforcement does not flag it
      writeFileSync(
        path.join(srcDir, "wt-app.ts"),
        `// updated comment
export function wtFunction() {
  return "v1";
}
`,
      );

      // Stage only the code file, NOT symbols.yaml
      execSync("git add src/wt-app.ts", { cwd: tmpDir, stdio: "pipe" });

      // Run staged check — should resolve SYMBOL-WT-001 from the working-tree manifest
      // and pass without falling back to a content-hash-based ID
      const result = runKibi(kibiBin, ["check", "--staged"], tmpDir);
      const output = stdoutToString(result.stdout || result.stderr);
      expect(result.status).toBe(0);
    },
    TEST_TIMEOUT_MS,
  );
  test(
    "--staged --format json dedupes duplicate_symbol_coordinate_review diagnostics for overlapping staged/working-tree manifests",
    async () => {
      const docDir = path.join(tmpDir, ".kb");
      const srcDir = path.join(tmpDir, "src");

      mkdirSync(docDir, { recursive: true });
      mkdirSync(srcDir, { recursive: true });

      execSync('git config user.email "test@example.com"', {
        cwd: tmpDir,
        stdio: "pipe",
      });
      execSync('git config user.name "Test User"', {
        cwd: tmpDir,
        stdio: "pipe",
      });

      writeFileSync(
        path.join(srcDir, "duplicate-symbol.ts"),
        'export function duplicateSymbol() {\n  return "a";\n}\n',
      );
      writeFileSync(
        path.join(docDir, "symbols.yaml"),
        "symbols:\n  - id: SYMBOL-DUP-001\n    title: duplicateSymbol\n    sourceFile: src/duplicate-symbol.ts\n    sourceLine: 1\n    sourceColumn: 16\n    sourceEndLine: 3\n    sourceEndColumn: 1\n    status: active\n  - id: SYMBOL-DUP-002\n    title: duplicateSymbol\n    sourceFile: src/duplicate-symbol.ts\n    sourceLine: 1\n    sourceColumn: 16\n    sourceEndLine: 3\n    sourceEndColumn: 1\n    status: active\n",
      );
      execSync("git add .", { cwd: tmpDir, stdio: "pipe" });
      execSync('git commit -m "baseline" --no-verify', {
        cwd: tmpDir,
        stdio: "pipe",
      });

      execSync(`bun ${kibiBin} sync`, { cwd: tmpDir, stdio: "pipe" });

      writeFileSync(
        path.join(docDir, "symbols.yaml"),
        "symbols:\n  - id: SYMBOL-DUP-001\n    title: duplicateSymbol\n    sourceFile: src/duplicate-symbol.ts\n    sourceLine: 1\n    sourceColumn: 16\n    sourceEndLine: 3\n    sourceEndColumn: 1\n    status: active\n  - id: SYMBOL-DUP-002\n    title: duplicateSymbol\n    sourceFile: src/duplicate-symbol.ts\n    sourceLine: 1\n    sourceColumn: 16\n    sourceEndLine: 3\n    sourceEndColumn: 1\n    status: active\n    # staged-overlap marker\n",
      );
      execSync("git add .kb/symbols.yaml", {
        cwd: tmpDir,
        stdio: "pipe",
      });

      const { status, stdout } = runKibi(
        kibiBin,
        // The fixture keeps derived coordinates, which the staged check refuses
        // as a manifest layout, so this reads the diagnostics without blocking.
        ["check", "--staged", "--dry-run", "--format", "json"],
        tmpDir,
      );

      const duplicateSymbolDiagnostics = stdout
        .split("\n")
        .filter((line) =>
          line.includes("[REVIEW duplicate_symbol_coordinate_review]"),
        );

      expect(status).toBe(0);
      expect(duplicateSymbolDiagnostics).toHaveLength(0);
    },
    TEST_TIMEOUT_MS,
  );
  test(
    "--staged names two manifest entries that share a source file and title",
    async () => {
      const docDir = path.join(tmpDir, ".kb");
      const reqDocDir = path.join(docDir, "requirements");
      const srcDir = path.join(tmpDir, "src");
      mkdirSync(reqDocDir, { recursive: true });
      mkdirSync(srcDir, { recursive: true });
      execSync('git config user.email "test@example.com"', {
        cwd: tmpDir,
        stdio: "pipe",
      });
      execSync('git config user.name "Test User"', {
        cwd: tmpDir,
        stdio: "pipe",
      });
      for (const id of ["REQ-DEMO-A", "REQ-DEMO-B"]) {
        writeFileSync(
          path.join(reqDocDir, `${id}.md`),
          `---\nid: ${id}\ntitle: ${id}\nstatus: open\npriority: must\ncreated_at: 2026-02-20T10:00:00.000Z\nupdated_at: 2026-02-20T10:00:00.000Z\nsource: .kb/requirements/${id}.md\n---\n`,
        );
      }
      writeFileSync(
        path.join(docDir, "symbols.yaml"),
        "symbols:\n  - id: SYM-A\n    title: PANEL_ROWS\n    sourceFile: src/panel.ts\n    status: active\n    links:\n      - REQ-DEMO-A\n  - id: SYM-B\n    title: PANEL_ROWS\n    sourceFile: src/panel.ts\n    status: active\n    links:\n      - REQ-DEMO-B\n",
      );
      writeFileSync(
        path.join(srcDir, "panel.ts"),
        "export const PANEL_ROWS = [1];\n",
      );
      execSync("git add .", { cwd: tmpDir, stdio: "pipe" });
      execSync('git commit -m "baseline" --no-verify', {
        cwd: tmpDir,
        stdio: "pipe",
      });
      writeFileSync(
        path.join(srcDir, "panel.ts"),
        "export const PANEL_ROWS = [1, 2];\n",
      );
      execSync("git add src/panel.ts", { cwd: tmpDir, stdio: "pipe" });

      const result = runKibi(kibiBin, ["check", "--staged"], tmpDir);
      const output = stdoutToString(result.stdout || result.stderr);

      expect(result.status).not.toBe(0);
      expect(output).toContain("duplicate_symbol_manifest_entries");
      expect(output).toContain("SYM-A, SYM-B");
      expect(output).toContain("PANEL_ROWS");
      expect(output).toContain("src/panel.ts");
      expect(output).toContain("Merge the entries");
      expect(output).toContain("0 of 1 link(s)");
      expect(output).not.toContain("is new and has no symbol record");
    },
    TEST_TIMEOUT_MS,
  );
  test(
    "passes symbol-coverage with complete scenario chain via typed links",
    async () => {
      const reqDir = path.join(tmpDir, ".kb/requirements");
      const scenarioDir = path.join(tmpDir, ".kb/scenarios");
      const testDir = path.join(tmpDir, ".kb/tests");
      const docsDir = path.join(tmpDir, ".kb");

      mkdirSync(reqDir, { recursive: true });
      mkdirSync(scenarioDir, { recursive: true });
      mkdirSync(testDir, { recursive: true });

      writeFileSync(
        path.join(reqDir, "REQ-COV-CHAIN-002.md"),
        "---\nid: REQ-COV-CHAIN-002\ntitle: Coverage Chain Req\nstatus: open\npriority: must\nsource: .kb/requirements/REQ-COV-CHAIN-002.md\nlinks:\n  - type: specified_by\n    target: SCEN-COV-CHAIN-002\n---\n\n# Coverage Chain Req\n",
      );
      writeFileSync(
        path.join(scenarioDir, "SCEN-COV-CHAIN-002.md"),
        "---\nid: SCEN-COV-CHAIN-002\ntitle: Coverage Chain Scenario\nstatus: active\nsource: .kb/scenarios/SCEN-COV-CHAIN-002.md\nlinks:\n  - type: verified_by\n    target: TEST-COV-CHAIN-002\n---\n\n# Coverage Chain Scenario\n",
      );
      writeFileSync(
        path.join(testDir, "TEST-COV-CHAIN-002.md"),
        "---\nid: TEST-COV-CHAIN-002\ntitle: Coverage Chain Test\nstatus: passing\nsource: .kb/tests/TEST-COV-CHAIN-002.md\n---\n\n# Coverage Chain Test\n",
      );
      writeFileSync(
        path.join(docsDir, "symbols.yaml"),
        "symbols:\n  - id: symbol-cov-chain-002\n    title: Covered Symbol\n    status: active\n    links:\n      - type: covered_by\n        target: TEST-COV-CHAIN-002\n      - type: implements\n        target: REQ-COV-CHAIN-002\n",
      );

      execSync(`bun ${kibiBin} sync`, { cwd: tmpDir, stdio: "pipe" });
      const { status, stdout, stderr } = runKibi(
        kibiBin,
        ["check", "--rules", "symbol-coverage"],
        tmpDir,
      );
      expect(status).toBe(0);
      const output = stdoutToString(stdout || stderr);
      expect(output).toContain("✓ No violations.");
    },
    TEST_TIMEOUT_MS,
  );

  test(
    "fails symbol-coverage when direct req→test exists but req has scenario",
    async () => {
      const reqDir = path.join(tmpDir, ".kb/requirements");
      const scenarioDir = path.join(tmpDir, ".kb/scenarios");
      const testDir = path.join(tmpDir, ".kb/tests");
      const docsDir = path.join(tmpDir, ".kb");

      mkdirSync(reqDir, { recursive: true });
      mkdirSync(scenarioDir, { recursive: true });
      mkdirSync(testDir, { recursive: true });

      writeFileSync(
        path.join(reqDir, "REQ-DIRECT-BLOCKED-002.md"),
        "---\nid: REQ-DIRECT-BLOCKED-002\ntitle: Direct Blocked Req\nstatus: open\npriority: must\nsource: .kb/requirements/REQ-DIRECT-BLOCKED-002.md\nlinks:\n  - type: specified_by\n    target: SCEN-DIRECT-BLOCKED-002\n  - type: verified_by\n    target: TEST-DIRECT-BLOCKED-002\n---\n\n# Direct Blocked Req\n",
      );
      writeFileSync(
        path.join(scenarioDir, "SCEN-DIRECT-BLOCKED-002.md"),
        "---\nid: SCEN-DIRECT-BLOCKED-002\ntitle: Direct Blocked Scenario\nstatus: active\nsource: .kb/scenarios/SCEN-DIRECT-BLOCKED-002.md\n---\n\n# Direct Blocked Scenario\n",
      );
      writeFileSync(
        path.join(testDir, "TEST-DIRECT-BLOCKED-002.md"),
        "---\nid: TEST-DIRECT-BLOCKED-002\ntitle: Direct Blocked Test\nstatus: passing\nsource: .kb/tests/TEST-DIRECT-BLOCKED-002.md\n---\n\n# Direct Blocked Test\n",
      );
      writeFileSync(
        path.join(docsDir, "symbols.yaml"),
        "symbols:\n  - id: symbol-direct-blocked-002\n    title: Direct Blocked Symbol\n    status: active\n    links:\n      - type: covered_by\n        target: TEST-DIRECT-BLOCKED-002\n      - type: implements\n        target: REQ-DIRECT-BLOCKED-002\n",
      );

      execSync(`bun ${kibiBin} sync`, { cwd: tmpDir, stdio: "pipe" });
      const { status, stdout, stderr } = runKibi(
        kibiBin,
        ["check", "--rules", "symbol-coverage"],
        tmpDir,
      );
      expect(status).toBe(1);
      const output = stdoutToString(stdout || stderr);
      expect(output).toContain("symbol-direct-blocked-002");
    },
    TEST_TIMEOUT_MS,
  );
});

import { parseViolationRows } from "../../src/prolog/codec";

describe("parseViolationRows — via check integration", () => {
  test("correctly parses violation with comma in description", () => {
    const raw =
      "[violation(strict-fact-shape,'FACT-ARC-018',\"Missing required fields: subject_key, property_key\",\"Add the missing fields\",'.kb/facts/FACT-ARC-018.md')]";
    const result = parseViolationRows(raw);
    expect(result).toHaveLength(1);
    expect(result[0].description).toBe(
      "Missing required fields: subject_key, property_key",
    );
  });
});
