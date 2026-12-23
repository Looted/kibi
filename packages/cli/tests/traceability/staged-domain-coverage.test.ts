import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import { extractFromMarkdownString } from "../../src/extractors/markdown.js";
import {
  collectStagedDomainCoverageViolations,
  stagedRequirementIds,
} from "../../src/traceability/staged-evidence-floor.js";
import {
  execFileSync,
  isolatedCliSandboxEnv,
} from "../helpers/isolated-env.js";

const kibiBin = path.resolve(import.meta.dir, "../../bin/kibi");
const REQUIREMENT_PATH = ".kb/requirements/REQ-channels.md";
const FACT_PATH = ".kb/facts/FACT-channels.md";

const REQUIREMENT = `---
id: REQ-channels
type: req
title: Every channel is supported
status: open
priority: must
origin:
  kind: agent
  recorded_at: '2026-01-01T00:00:00.000Z'
links:
  - type: requires_property
    target: FACT-channels
---
Every channel must be supported.

## Context

Added by an agent from reading src/channels.ts; who asked for it and why were not stated.

## Source

> Every channel must be supported.
`;

function fact(withDomain: boolean): string {
  return `---
id: FACT-channels
type: fact
title: The channels
status: active
fact_kind: property_value
subject_key: notifier.channels
property_key: supported
operator: eq
value_type: set
value_set:
  - email
${withDomain ? "domain_source: SYM-channels\n" : ""}---
`;
}

let root: string;

function kibi(...args: string[]): void {
  execFileSync("bun", [kibiBin, ...args], {
    cwd: root,
    env: isolatedCliSandboxEnv(),
    stdio: "pipe",
  });
}

const staged = (content: string, file: string) => ({
  ...extractFromMarkdownString(content, file),
  sourceFile: file,
});

const git = (...args: string[]) =>
  execFileSync("git", args, { cwd: root, stdio: "pipe" });

/** The index as one tree, the way the staged snapshot captures it. */
function indexTree() {
  const tree = git("write-tree").toString("utf8").trim();
  return { tree, readGit: (args: readonly string[]) => git(...args) };
}

function judge(
  over: Partial<
    Parameters<typeof collectStagedDomainCoverageViolations>[0]
  > = {},
) {
  return collectStagedDomainCoverageViolations({
    workspaceRoot: root,
    branch: "main",
    requirementIds: [],
    stagedPaths: [],
    schemaVersion: 23,
    stagedEntities: [staged(fact(true), FACT_PATH)],
    level: "test",
    codeTree: indexTree(),
    ...over,
  });
}

beforeAll(() => {
  root = mkdtempSync(path.join(os.tmpdir(), "kibi-staged-domain-"));
  git("init", "-q", "-b", "main");
  kibi("init");
  mkdirSync(path.join(root, "src"), { recursive: true });
  writeFileSync(
    path.join(root, "src", "channels.ts"),
    'export const CHANNELS = ["email", "sms"];\n',
  );
  writeFileSync(
    path.join(root, ".kb", "symbols.yaml"),
    `symbols:
  - id: SYM-channels
    title: CHANNELS
    sourceFile: src/channels.ts
    status: active
    symbol_role: behavioral
    relationships:
      - type: implements
        target: REQ-channels
`,
  );
  mkdirSync(path.join(root, ".kb", "facts"), { recursive: true });
  writeFileSync(path.join(root, REQUIREMENT_PATH), REQUIREMENT);
  writeFileSync(path.join(root, FACT_PATH), fact(true));
  git("add", "-A");
  kibi("sync");
});

afterAll(() => {
  rmSync(root, { recursive: true, force: true });
});

describe("stagedRequirementIds", () => {
  test("lists the current requirements whose documents are staged", () => {
    const retired = REQUIREMENT.replace(
      "status: open",
      "status: retired",
    ).replace("id: REQ-channels", "id: REQ-old");
    expect(
      stagedRequirementIds([
        { path: REQUIREMENT_PATH, content: REQUIREMENT },
        { path: ".kb/requirements/REQ-old.md", content: retired },
        { path: FACT_PATH, content: fact(true) },
        { path: ".kb/requirements/REQ-deleted.md" },
        { path: "src/channels.ts", content: "export {}" },
      ]),
    ).toStrictEqual(["REQ-channels"]);
  });
});

describe("collectStagedDomainCoverageViolations", () => {
  test("judges the requirements whose domain lives in a staged file", async () => {
    const findings = await judge({ stagedPaths: ["src/channels.ts"] });
    expect(findings.map((finding) => finding.rule)).toStrictEqual([
      "domain-member-uncovered",
    ]);
    expect(findings[0]?.entityId).toBe("REQ-channels");
    expect(findings[0]?.description).toContain(
      "the code also has sms, which the fact does not name",
    );
  }, 120_000);

  test("judges a staged requirement whatever else is staged", async () => {
    const findings = await judge({ requirementIds: ["REQ-channels"] });
    expect(findings).toHaveLength(1);
  }, 120_000);

  test("leaves alone a commit that touches neither the requirement nor the domain", async () => {
    expect(await judge({ stagedPaths: ["README.md"] })).toStrictEqual([]);
  }, 120_000);

  test("judges a staged domain fact whose requirement is not staged", async () => {
    const findings = await judge({ stagedPaths: [FACT_PATH] });
    expect(findings.map((finding) => finding.entityId)).toStrictEqual([
      "REQ-channels",
    ]);
    // A fact the commit does not stage brings nothing into scope.
    expect(
      await judge({ stagedPaths: [".kb/facts/FACT-other.md"] }),
    ).toStrictEqual([]);
  }, 120_000);

  test("reads the domain from the staged tree, not the working tree", async () => {
    const path_ = path.join(root, "src", "channels.ts");
    const original = 'export const CHANNELS = ["email", "sms"];\n';
    try {
      // Staged: email only. Working tree: email, sms.
      writeFileSync(path_, 'export const CHANNELS = ["email"];\n');
      git("add", "src/channels.ts");
      writeFileSync(path_, original);
      const stagedOnly = await judge({ stagedPaths: ["src/channels.ts"] });
      expect(stagedOnly).toHaveLength(1);
      expect(stagedOnly[0]?.description).not.toContain("sms");
      // Staged: both. Working tree: a member more.
      writeFileSync(path_, original);
      git("add", "src/channels.ts");
      writeFileSync(
        path_,
        'export const CHANNELS = ["email", "sms", "push"];\n',
      );
      expect(await judge({ stagedPaths: ["src/channels.ts"] })).toHaveLength(1);
      const [finding] = await judge({ stagedPaths: ["src/channels.ts"] });
      expect(finding?.description).toContain("which the fact does not name");
      expect(finding?.description).not.toContain("push");
    } finally {
      writeFileSync(path_, original);
      git("add", "src/channels.ts");
    }
  }, 120_000);

  test("reports a tree it cannot read", async () => {
    await expect(
      judge({
        stagedPaths: ["src/channels.ts"],
        codeTree: {
          tree: "not-a-tree",
          readGit: () => {
            throw new Error("no such tree");
          },
        },
      }),
    ).rejects.toThrow("no such tree");
  }, 120_000);

  test("takes the domain's file from the staged manifest, and brings in what it imports", async () => {
    const path_ = path.join(root, "src", "channels.ts");
    const original = readFileSync(path_, "utf8");
    try {
      // The domain moved to src/notifier.ts and imports a list from
      // src/more.ts; the store still records src/channels.ts.
      writeFileSync(
        path.join(root, "src", "notifier.ts"),
        'import { MORE } from "./more.ts";\nexport const RENAMED = ["email", ...MORE];\n',
      );
      writeFileSync(
        path.join(root, "src", "more.ts"),
        'export const MORE = ["sms"];\n',
      );
      git("add", "src/notifier.ts", "src/more.ts");
      const stagedSymbol = (sourceFile: string | undefined) => ({
        entity: {
          id: "SYM-channels",
          type: "symbol",
          title: "RENAMED",
        },
        relationships: [],
        ...(sourceFile === undefined ? {} : { sourceFile }),
      });
      const moved = [
        staged(fact(true), FACT_PATH),
        stagedSymbol("src/notifier.ts"),
      ] as NonNullable<Parameters<typeof judge>[0]>["stagedEntities"];
      const byImport = await judge({
        stagedPaths: ["src/more.ts"],
        stagedEntities: moved,
      });
      expect(byImport.map((finding) => finding.entityId)).toStrictEqual([
        "REQ-channels",
      ]);
      expect(byImport[0]?.description).toContain(
        "the code also has sms, which the fact does not name",
      );
      // Without the staged symbol the store's path is judged, and untouched.
      expect(await judge({ stagedPaths: ["src/more.ts"] })).toStrictEqual([]);
      // A staged symbol without a file leaves the store's in force.
      expect(
        await judge({
          stagedPaths: ["src/more.ts"],
          stagedEntities: [
            staged(fact(true), FACT_PATH),
            stagedSymbol(undefined),
          ] as NonNullable<Parameters<typeof judge>[0]>["stagedEntities"],
        }),
      ).toStrictEqual([]);
    } finally {
      git("rm", "-q", "-f", "--cached", "src/notifier.ts", "src/more.ts");
      rmSync(path.join(root, "src", "notifier.ts"), { force: true });
      rmSync(path.join(root, "src", "more.ts"), { force: true });
      writeFileSync(path_, original);
    }
  }, 120_000);

  test("judges any staged file when the domain's file loads something it cannot place", async () => {
    const path_ = path.join(root, "src", "channels.ts");
    const original = readFileSync(path_, "utf8");
    try {
      // A load of a package that is not installed may be any staged file.
      writeFileSync(
        path_,
        `import type { Unplaced } from "not-installed-package";\n${original}`,
      );
      git("add", "src/channels.ts");
      const findings = await judge({ stagedPaths: ["src/unrelated.ts"] });
      expect(findings.map((finding) => finding.entityId)).toStrictEqual([
        "REQ-channels",
      ]);
    } finally {
      writeFileSync(path_, original);
      git("add", "src/channels.ts");
    }
  }, 120_000);

  test("judges a staged domain fact over the one the store holds", async () => {
    // The staged fact drops domain_source: the store's copy is replaced, so
    // nothing names a code-read domain any more.
    expect(
      await judge({
        stagedEntities: [staged(fact(false), FACT_PATH)],
        requirementIds: ["REQ-channels"],
      }),
    ).toStrictEqual([]);
  }, 120_000);

  test("judges nothing before schema 23, below the verification level, without a staged domain or without a store", async () => {
    const touched = { stagedPaths: ["src/channels.ts"] };
    expect(await judge({ ...touched, schemaVersion: 22 })).toStrictEqual([]);
    expect(await judge({ ...touched, schemaVersion: undefined })).toStrictEqual(
      [],
    );
    expect(await judge({ ...touched, level: "remember" })).toStrictEqual([]);
    expect(
      await judge({
        ...touched,
        stagedEntities: [staged(fact(false), FACT_PATH)],
      }),
    ).toStrictEqual([]);
    expect(await judge({ ...touched, branch: "no-such-branch" })).toStrictEqual(
      [],
    );
  }, 120_000);
});
