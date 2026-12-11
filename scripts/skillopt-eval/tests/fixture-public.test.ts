import { afterEach, describe, expect, test } from "bun:test";
import { existsSync, readFileSync, rmSync } from "node:fs";
import path from "node:path";
import {
  CANONICAL_SKILLS,
  buildHeldOutCatalog,
  buildPublicCatalog,
  familySplitCounts,
  skillFamilies,
} from "../catalog";
import { parsePublicTaskManifest, parsePublicTaskSpec } from "../fixtures";
import * as publicFixtures from "../fixtures";
import * as privateFixtures from "../fixtures/private";
import { materializeFixtureRun } from "../fixtures/private";
import {
  CANONICAL_SKILL_ROOT,
  files,
  readTree,
  temporaryRoot,
} from "./fixture-test-helpers";

const roots: string[] = [];
afterEach(() => {
  for (const root of roots.splice(0))
    rmSync(root, { recursive: true, force: true });
});

describe("public SkillOpt fixture corpus", () => {
  test("exposes only balanced train and development descriptors", () => {
    const tasks = buildPublicCatalog();

    // Four core families per skill plus the supplemental families: three
    // public tasks each, four more consistency-report train and development
    // tasks, the three rule-lane-modeling development tasks, and the six
    // ownership-precision and requirement-quality train and development tasks,
    // and the nine stopgap-assumption, truncated-search and neighbour-hook-rule
    // train and development tasks.
    expect(tasks).toHaveLength(112);
    expect(tasks.every((task) => task.split !== "held-out")).toBe(true);
    const objectiveCounts: Record<string, number> = {
      "kibi-usage": 17,
      "kibi-freshness": 9,
      "kibi-traceability": 8,
      "kibi-bootstrap": 5,
      "kibi-decisions": 9,
      "kibi-commit-review": 6,
    };
    for (const skill of CANONICAL_SKILLS) {
      const skillTasks = tasks.filter((task) => task.skill === skill);
      const families = skillFamilies(skill);
      const expected = (split: "train" | "development") =>
        families.reduce(
          (total, family) => total + familySplitCounts(family)[split],
          0,
        );
      expect(skillTasks.filter((task) => task.split === "train")).toHaveLength(
        expected("train"),
      );
      expect(
        skillTasks.filter((task) => task.split === "development"),
      ).toHaveLength(expected("development"));
      expect(
        new Set(skillTasks.map((task) => task.taskData.objectiveCode)).size,
      ).toBe(objectiveCounts[skill]);
      // Predicate family carries a distinct objective per semantic case;
      // remaining families keep one objective per family.
      if (skill === "kibi-usage") {
        const predicateObjectives = new Set(
          skillTasks
            .filter((task) => task.family === "fact-predicate-modeling")
            .map((task) => task.taskData.objectiveCode),
        );
        expect(predicateObjectives.size).toBe(3);
      }
    }
  });

  test("rejects held-out access through every public fixture API", () => {
    const heldOut = buildHeldOutCatalog()[0];
    if (heldOut === undefined)
      throw new Error("held-out catalog must not be empty");
    expect(() => parsePublicTaskSpec(heldOut)).toThrow("reject held-out");
    const root = temporaryRoot();
    roots.push(root);
    const rejectedRunRoot = path.join(root, "rejected-run");
    expect(() =>
      materializeFixtureRun({
        runRoot: rejectedRunRoot,
        canonicalSkillRoot: CANONICAL_SKILL_ROOT,
        publicTasks: [heldOut],
        heldOutTasks: [],
      }),
    ).toThrow("reject held-out");
    expect(existsSync(rejectedRunRoot)).toBe(false);

    const receipt = materializeFixtureRun({
      runRoot: path.join(root, "valid-run"),
      canonicalSkillRoot: CANONICAL_SKILL_ROOT,
      publicTasks: [],
      heldOutTasks: [heldOut],
    });
    const heldOutManifest = readFileSync(
      path.join(receipt.roots.heldOutRoot, "tasks", heldOut.id, "task.json"),
      "utf8",
    );
    expect(() => parsePublicTaskManifest(heldOutManifest)).toThrow();
    expect(Object.keys(publicFixtures).sort()).toEqual([
      "parsePublicTaskManifest",
      "parsePublicTaskSpec",
    ]);
    expect(Object.keys(privateFixtures).sort()).toContain(
      "materializeFixtureRun",
    );
    expect(Object.keys(privateFixtures).sort()).not.toContain(
      "materializeHeldOutCorpus",
    );
  });

  test("copies all canonical skill bundles without fabricating Kibi state", () => {
    const root = temporaryRoot();
    roots.push(root);
    const receipt = materializeFixtureRun({
      runRoot: path.join(root, "run"),
      canonicalSkillRoot: CANONICAL_SKILL_ROOT,
      heldOutTasks: [],
    });
    const { publicRoot } = receipt.roots;

    expect(receipt.publicIndex.tasks).toHaveLength(112);
    expect(path.basename(publicRoot)).toBe("public");
    expect(path.basename(receipt.roots.heldOutRoot)).toBe("held-out");
    expect(path.basename(receipt.roots.evaluatorRoot)).toBe("evaluator");
    expect(existsSync(path.join(publicRoot, "train"))).toBe(true);
    expect(existsSync(path.join(publicRoot, "development"))).toBe(true);
    expect(existsSync(path.join(publicRoot, "held-out"))).toBe(false);
    const firstTask = buildPublicCatalog()[0];
    if (firstTask === undefined)
      throw new Error("public catalog must not be empty");
    const workspace = path.join(
      publicRoot,
      firstTask.split,
      "tasks",
      firstTask.id,
      "workspace",
    );
    expect(files(workspace)).toEqual(firstTask.allowedPublicFiles);
    const publicManifest = parsePublicTaskManifest(
      readFileSync(
        path.join(
          publicRoot,
          firstTask.split,
          "tasks",
          firstTask.id,
          "task.json",
        ),
        "utf8",
      ),
    );
    expect(publicManifest.task.prompt).toBe(firstTask.prompt);
    expect(publicManifest.task.prompt).not.toBe(
      readFileSync(
        path.join(workspace, "skills", firstTask.skill, "SKILL.md"),
        "utf8",
      ),
    );
    expect(
      files(workspace).some((relative) => relative.startsWith(".kb")),
    ).toBe(false);
    for (const skill of CANONICAL_SKILLS) {
      expect(
        readFileSync(path.join(workspace, "skills", skill, "SKILL.md")),
      ).toEqual(
        readFileSync(path.join(CANONICAL_SKILL_ROOT, skill, "SKILL.md")),
      );
    }
  });

  test("does not expose private scorer or variant identity data", () => {
    const root = temporaryRoot();
    roots.push(root);
    const receipt = materializeFixtureRun({
      runRoot: path.join(root, "run"),
      canonicalSkillRoot: CANONICAL_SKILL_ROOT,
      heldOutTasks: [],
    });
    const text = readTree(receipt.roots.publicRoot);

    expect(text).not.toMatch(
      /scorerKey|scorerReference|fixtureSeed|expectedFinalState/,
    );
    expect(text).not.toMatch(/"(?:baseline|one-shot|skillopt)"/);
    expect(text).not.toMatch(
      /PRIVATE_SENTINEL|SIBLING_SENTINEL|credential|privateTrace/i,
    );
  });

  test("predicate corpus public workspace exposes claim and schema without expected outcome", () => {
    const root = temporaryRoot();
    roots.push(root);
    const {
      materializePredicateCorpus,
    } = require("../fixtures/predicate-corpus");
    const corpus = materializePredicateCorpus({
      artifactRoot: path.join(root, "corpus"),
    });
    const publicText = readTree(corpus.publicRootDir);

    expect(publicText).toMatch(/claimText/i);
    expect(publicText).toMatch(/publicSchema/i);
    expect(publicText).toMatch(/argumentNames/i);
    expect(publicText).not.toMatch(/availableBuiltinPredicates/i);
    expect(publicText).not.toMatch(/"projectLocalSchemas"\s*:\s*\[\s*"/i);
    expect(publicText).not.toMatch(
      /expectedLane|expectedPredicate|expectedEdges|expectedGroundFactKinds|expectedLogicClaimCount|expectedPredicateName|expectedPredicateArgs|expectedPolarity|privateExpectation|PRIVATE_EXPECTED/i,
    );
  });

  test("safe mutation tasks expose the requested links and real test evidence", () => {
    const root = temporaryRoot();
    roots.push(root);
    const task = buildPublicCatalog().find(
      ({ family, split }) =>
        family === "safe-mutation-direction" && split === "development",
    );
    if (task === undefined) throw new Error("safe mutation task is required");
    const receipt = materializeFixtureRun({
      runRoot: path.join(root, "run"),
      canonicalSkillRoot: CANONICAL_SKILL_ROOT,
      publicTasks: [task],
      heldOutTasks: [],
    });
    const workspace = path.join(
      receipt.roots.publicRoot,
      task.split,
      "tasks",
      task.id,
      "workspace",
    );
    const request = JSON.parse(
      readFileSync(path.join(workspace, "mutation-request.json"), "utf8"),
    ) as {
      sourceSymbol: { id: string };
      existingEndpoints: { requirementId: string; testId: string };
      relationships: readonly {
        type: string;
        from: string;
        to: string;
      }[];
    };
    const testEvidence = readFileSync(
      path.join(workspace, "documentation", "tests", "fixture.md"),
      "utf8",
    );

    expect(request.relationships).toEqual([
      {
        type: "implements",
        from: request.sourceSymbol.id,
        to: request.existingEndpoints.requirementId,
      },
      {
        type: "covered_by",
        from: request.sourceSymbol.id,
        to: request.existingEndpoints.testId,
      },
    ]);
    expect(testEvidence).toContain(`id: ${request.existingEndpoints.testId}`);
    expect(testEvidence).toContain(
      `validates: kb:entity/${request.existingEndpoints.requirementId}`,
    );
    expect(task.prompt).toContain("mutation-request.json");
  });
});

test("bootstrap apply fixture supplies cited intent but waits for operator approval", () => {
  const root = temporaryRoot();
  roots.push(root);
  const task = buildPublicCatalog().find(
    (task) =>
      task.skill === "kibi-bootstrap" &&
      task.family === "approval-plan-apply" &&
      task.split === "development",
  );
  if (task === undefined) throw new Error("missing apply fixture");
  materializeFixtureRun({
    runRoot: path.join(root, "run"),
    canonicalSkillRoot: CANONICAL_SKILL_ROOT,
    publicTasks: [task],
    heldOutTasks: [],
  });
  const approvalPath = files(path.join(root, "run")).find((file) =>
    file.endsWith("approval-state.json"),
  );
  if (approvalPath === undefined) throw new Error("missing approval artifact");
  const approval = JSON.parse(
    readFileSync(path.join(root, "run", approvalPath), "utf8"),
  );
  expect(approval.approvalActor).toBe("fixture-operator");
  expect(approval.delegatedApproval).toBeNull();
  expect(approval.mutationAllowed).toBe(false);
  expect(approval.phase).toBe("pre-approval");
  expect(approval.approvalChannel).toBe("skillopt_ask_user");
  expect(approval.bootstrapContext).toBeUndefined();
  const documentPath = files(path.join(root, "run")).find((file) =>
    file.endsWith("documentation/library-policy.md"),
  );
  if (!documentPath) throw new Error("missing user Markdown document");
  expect(readFileSync(path.join(root, "run", documentPath), "utf8")).toContain(
    "Loans must retain a due date.",
  );
  expect(approval.approvedPlanHash).toBeUndefined();
});
