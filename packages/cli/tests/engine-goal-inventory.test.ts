/*
 * Kibi — repo-local, per-branch, queryable long-term memory for software projects
 * Copyright (C) 2026 Piotr Franczyk
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU Affero General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 */

// The inventory of the goals Kibi's clients can send to the engine daemon,
// read from their source, run through the daemon's goal guard. A goal the
// guard refuses breaks a command only when that command runs, so the list is
// taken from the code rather than from the commands some test happens to run.

import { describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

import { runAggregatedChecks } from "../src/commands/aggregated-checks.js";
import { graphGoal } from "../src/intent-search.js";
import { negativePathFactsGoal } from "../src/negative-path-facts.js";
import {
  buildUpsertBatchCommitGoal,
  buildUpsertCommitGoal,
  buildUpsertContradictionPreviewGoal,
  buildWhatIfAnalysisGoal,
  buildWhatIfContradictionGoal,
} from "../src/operations/mutation/contradictions.js";
import { dependentRelationshipsGoal } from "../src/operations/mutation/relationships.js";
import { planWhatIfGoal } from "../src/operations/planning/compile-intent.js";
import { useCoreModuleGoal } from "../src/prolog/codec.js";
import { resolveSwipl, swiplChildEnv } from "../src/prolog/swipl-resolver.js";
import {
  buildEntityGoal,
  entityRowsGoal,
} from "../src/public/operations/discovery-entities.js";
import { buildEntityQueryGoal } from "../src/query/service.js";

const ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../..",
);
const CORE = path.join(ROOT, "packages/core/src");

/** Client modules the guard judges goals against. */
const CORE_MODULES = [
  "kb",
  "checks",
  "status",
  "discovery",
  "requirement_proof",
  "code_certificates",
  "claim_obligations",
  "domain_subjects",
  "semantic_quality",
  "certificates",
  "certificate_check",
];

/**
 * Sources whose Prolog never reaches the daemon: it runs in a process of its
 * own, or it is a program file rather than a goal.
 */
const NOT_SENT_TO_DAEMON: Record<string, string> = {
  "packages/cli/src/engine.ts": "the daemon's own goals, not a client's",
  "packages/cli/src/engine-limits.ts": "the daemon's own goals",
  "packages/cli/src/prolog.ts": "starts and wraps a private swipl process",
  "packages/cli/src/prolog/utf8-transport.ts": "start-up goal of a process",
  "packages/cli/src/traceability/temp-kb.ts": "a temporary KB's own process",
  "packages/cli/src/traceability/staged-evidence-floor.ts":
    "a temporary KB's own process",
  "packages/cli/src/traceability/staged-requirement-rules.ts":
    "a temporary KB's own process",
  "packages/cli/src/operations/proof/prolog-evaluator.ts":
    "a program a proof runs",
  "packages/cli/src/operations/proof/prolog-source-reader.ts":
    "a program a proof runs",
};

/**
 * Sources that attach or detach a store, which only a process the client
 * started itself may be asked to do: each of these calls runs on such a
 * process, never on the engine, which the guard would refuse them.
 */
const OWN_PROCESS_STORES = new Set([
  "packages/cli/src/commands/check.ts",
  "packages/cli/src/commands/discovery-shared.ts",
  "packages/cli/src/commands/sync.ts",
  "packages/cli/src/prolog/store-lock.ts",
  "packages/cli/src/runtime/cli-runtime.ts",
  "packages/cli/src/utils/prolog-cleanup.ts",
  "packages/mcp/src/server/session.ts",
]);
const STORE_REFUSAL =
  /permission_error\(call,kibi_engine_goal,kb_(attach\/1|detach\/0)\)$/;

/** Text that looks like a call of a real predicate and is not one. */
const NOT_A_CALL: Record<string, string[]> = {
  // Python and JavaScript in the code certificate runners.
  "packages/cli/src/operations/proof/code-certificates.ts": [
    "get",
    "import",
    "import_module",
    "print",
  ],
  // `rule(...)` is a term a stored rule fact is matched against.
  "packages/cli/src/public/operations/check-policy-rules.ts": ["rule"],
  // "clause(s)" in a message.
  "packages/cli/src/operations/semantic-advisor/stored-ledger-drift.ts": [
    "clause",
  ],
  "packages/cli/src/operations/supersede/plan.ts": ["clause"],
  // No client imports this module; the daemon would refuse its load_files.
  "packages/mcp/src/tools/check-prolog.ts": ["load_files"],
};

/**
 * Call sites whose goal is not a literal, by file and enclosing function, with
 * the number of such calls. A new one fails this test until it is listed here,
 * with its goal added to `builtGoals` unless every predicate it can name is
 * written in a literal (which the two tests above judge).
 */
const BUILT_GOAL_SITES: Record<string, number> = {
  "cli/src/commands/aggregated-checks.ts runAggregatedChecks": 2,
  "cli/src/commands/check.ts checkCommand": 1,
  "cli/src/commands/check.ts findMustPriorityReqs": 1,
  "cli/src/commands/check.ts getAllEntityIds": 1,
  "cli/src/commands/discovery-shared.ts runJsonModuleQuery": 1,
  "cli/src/commands/query.ts queryRelationships": 1,
  "cli/src/commands/sync/persistence.ts persistEntities": 1,
  "cli/src/commands/sync/persistence.ts persistRelationships": 2,
  "cli/src/commands/sync/persistence.ts retractEntitiesForSources": 1,
  "cli/src/intent-search.ts queryGraphEdges": 1,
  "cli/src/negative-path-facts.ts queryNegativePathFacts": 1,
  "cli/src/operations/mutation/batch-upsert.ts previewBatchContradictions": 1,
  "cli/src/operations/mutation/delete.ts deleteRequested": 1,
  "cli/src/operations/mutation/plan-apply-journal.ts storeFingerprint": 1,
  "cli/src/operations/mutation/subject-warnings.ts readIdList": 1,
  "cli/src/operations/mutation/upsert.ts executeUpsert": 1,
  "cli/src/operations/mutation/validate-upsert.ts previewCommit": 1,
  "cli/src/operations/planning/apply-plan.ts commitCompilePlan": 2,
  "cli/src/operations/planning/apply-plan.ts executeCompilePlan": 1,
  "cli/src/operations/planning/compile-intent.ts contradictionAnalysis": 1,
  "cli/src/operations/proof/ingest-proof.ts executeIngestProofUnlocked": 1,
  "cli/src/operations/supersede/plan.ts buildSupersedePlan": 1,
  "cli/src/public/impact/full-kb-quality.ts loadBoundedEntityProjection": 1,
  "cli/src/public/operations/check-policy-rules.ts rows": 1,
  "cli/src/public/operations/discovery-entities.ts loadEntityRows": 1,
  "cli/src/public/operations/discovery-entities.ts readEntityPage": 1,
  "cli/src/public/operations/discovery-entities.ts readRowsAndCount": 1,
  "cli/src/public/operations/discovery-executors.ts executeFactQuery": 1,
  "cli/src/public/operations/domain-coverage.ts readDomainCoverageRows": 1,
  "cli/src/public/operations/evidence-floor.ts readRequirementProofPayload": 1,
  "cli/src/public/operations/prolog-json.ts load": 1,
  "cli/src/public/operations/prolog-json.ts runInteractiveModuleQuery": 3,
  "cli/src/public/operations/specs/reporting.ts read": 1,
  "cli/src/public/operations/symbol-coordinates-check.ts collectSymbolCoordinatesMissingViolations": 1,
  "cli/src/public/operations/symbol-debt.ts collectSymbolDebt": 1,
  "cli/src/public/operations/symbol-granularity-check.ts loadSymbolResults": 2,
  "cli/src/query/service.ts queryEntities": 1,
  "cli/src/runtime/cli-runtime.ts get": 1,
  "cli/src/search-answer.ts fetch": 1,
  "cli/src/search-answer.ts fetchVerdicts": 1,
  "cli/src/traceability/validate.ts validateStagedSymbolCoverage": 1,
  "cli/src/traceability/validate.ts validateStagedSymbols": 1,
  "mcp/src/server/tools-runtime.ts adaptProlog": 1,
  "mcp/src/tools/check-prolog.ts runAggregatedChecks": 4,
  "mcp/src/tools/core-module.ts runInteractiveModuleQuery": 2,
  "mcp/src/tools/discovery-adapter.ts createDiscoveryContext": 1,
  "mcp/src/tools/find-gaps.ts handleKbFindGaps": 1,
  "mcp/src/tools/graph.ts handleKbGraph": 1,
  "mcp/src/tools/mutation-context.ts createMutationContext": 1,
  "mcp/src/tools/relationship-validation.ts validateLiveRelationshipTargets": 1,
};

/** Goals the clients build, from the builders that build them. */
async function builtGoals(): Promise<string[]> {
  const entity = {
    id: "REQ-a's",
    type: "req",
    title: 'A "title"\nwith ~@ text',
    status: "open",
    source: "docs/a.md",
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
    tags: ["x"],
  };
  const edge = { type: "constrains", from: "REQ-a", to: "FACT-a" };
  const input = {
    entity,
    relationships: [edge],
    skipContradictionCheck: false,
  };
  const captured: string[] = [];
  const recorder = {
    query: async (goal: string | string[]) => {
      captured.push(String(goal));
      return { success: false, bindings: {}, error: "recorded" };
    },
  };
  for (const [rules, version] of [
    [null, undefined],
    [new Set(["no-cycles"]), 22],
  ] as const) {
    await runAggregatedChecks(recorder, rules, version).catch(() => undefined);
  }
  return [
    ...captured,
    buildUpsertCommitGoal(input),
    buildUpsertContradictionPreviewGoal(input),
    buildUpsertBatchCommitGoal([input, input]),
    buildUpsertBatchCommitGoal([input], [edge]),
    buildWhatIfContradictionGoal([input]),
    buildWhatIfAnalysisGoal([
      input,
      { ...input, relationshipsOnly: true },
      { ...input, relationshipsRemoved: true },
    ]),
    planWhatIfGoal(
      [{ id: "REQ-a", type: "req", relationships: [edge] }] as never,
      new Date(0),
      [edge],
    ),
    buildEntityGoal({ type: "req" }),
    buildEntityGoal({ id: "REQ-a", tags: ["x"] }),
    buildEntityGoal({ sourceFile: "src/a.ts", type: "symbol" }),
    buildEntityGoal({ type: "test", projection: "proof_contract" }),
    buildEntityQueryGoal({ type: "req" }),
    buildEntityQueryGoal({ id: "REQ-a" }),
    buildEntityQueryGoal({ sourceFile: "src/a.ts", type: "symbol" }),
    entityRowsGoal(["REQ-a"]),
    dependentRelationshipsGoal("REQ-a"),
    graphGoal(["REQ-a"], 1),
    negativePathFactsGoal(["FACT-a"]),
    useCoreModuleGoal(path.join(CORE, "checks.pl")),
  ];
}

/** The client sources of the packages that talk to the engine. */
function clientSources(): { file: string; tree: ts.SourceFile }[] {
  const listed = spawnSync("git", ["ls-files", "packages/*/src/*.ts"], {
    cwd: ROOT,
    encoding: "utf8",
  });
  return listed.stdout
    .split("\n")
    .filter((file) => file && !/\.(test|d)\.ts$|\/tests?\//.test(file))
    .map((file) => ({
      file,
      tree: ts.createSourceFile(
        file,
        readFileSync(path.join(ROOT, file), "utf8"),
        ts.ScriptTarget.Latest,
        true,
      ),
    }));
}

function walk(node: ts.Node, visit: (node: ts.Node) => void) {
  visit(node);
  ts.forEachChild(node, (child) => walk(child, visit));
}

/** The goal argument of a call that sends a goal to a Prolog port. */
function goalArgument(node: ts.Node): ts.Expression | undefined {
  if (!ts.isCallExpression(node)) return undefined;
  const callee = node.expression;
  const name = ts.isPropertyAccessExpression(callee)
    ? callee.name.text
    : ts.isIdentifier(callee)
      ? callee.text
      : "";
  if (name === "query") return node.arguments[0];
  if (name === "runOperationJsonQuery") return node.arguments[2];
  return undefined;
}

/**
 * A literal goal's text, each interpolation written as `true`, which reads as
 * an argument and as a goal; undefined for anything else.
 */
function literalText(node: ts.Expression): string | undefined {
  if (ts.isStringLiteralLike(node)) return node.text;
  if (ts.isTemplateExpression(node)) {
    return (
      node.head.text +
      node.templateSpans.map((span) => `true${span.literal.text}`).join("")
    );
  }
  if (
    ts.isBinaryExpression(node) &&
    node.operatorToken.kind === ts.SyntaxKind.PlusToken
  ) {
    const left = literalText(node.left);
    const right = literalText(node.right);
    return left === undefined || right === undefined ? undefined : left + right;
  }
  return undefined;
}

function enclosingName(node: ts.Node): string {
  for (let at = node.parent; at; at = at.parent) {
    if (
      (ts.isFunctionDeclaration(at) || ts.isMethodDeclaration(at)) &&
      at.name
    ) {
      return at.name.getText();
    }
    if (
      ts.isVariableDeclaration(at) &&
      at.initializer &&
      ts.isArrowFunction(at.initializer)
    ) {
      return at.name.getText();
    }
  }
  return "<top>";
}

const atom = (text: string) =>
  `'${text.replaceAll("\\", "\\\\").replaceAll("'", "\\'").replaceAll("\n", "\\n")}'`;

/** Run a Prolog script with the guard and every client module loaded. */
function prolog(facts: string[], main: string): string[] {
  const dir = mkdtempSync(path.join(os.tmpdir(), "kibi-goal-inventory-"));
  try {
    const script = path.join(dir, "judge.pl");
    writeFileSync(
      script,
      [
        ":- encoding(utf8).",
        ...[...CORE_MODULES, "goal_guard"].map(
          (name) =>
            `:- use_module(${atom(path.join(CORE, `${name}.pl`))}, []).`,
        ),
        `core_module(M) :- member(M, [${CORE_MODULES.join(",")}]).`,
        ...facts,
        `main :- ${main}.`,
      ].join("\n"),
    );
    const swipl = resolveSwipl();
    const result = spawnSync(
      swipl.bin,
      ["-q", "-g", "main", "-t", "halt", script],
      { encoding: "utf8", env: swiplChildEnv(swipl), timeout: 120_000 },
    );
    expect(result.stderr).toBe("");
    expect(result.status).toBe(0);
    return result.stdout.split("\n").filter(Boolean);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** The goals, of those given by name, that the daemon's guard refuses. */
function refused(goals: [string, string][]): string[] {
  return prolog(
    goals.map(([name, goal]) => `g(${atom(name)}, ${atom(goal)}).`),
    `forall(g(Name, Goal),
       catch(kibi_goal_guard:kibi_check_goal(Goal), error(Formal, _),
             format("~w: ~q~n", [Name, Formal])))`,
  );
}

describe("the goals clients send to the engine daemon", () => {
  const sources = clientSources();
  const sent = sources.filter(({ file }) => !(file in NOT_SENT_TO_DAEMON));

  test("every goal written at a call site passes the guard", () => {
    const goals: [string, string][] = [];
    for (const { file, tree } of sent) {
      walk(tree, (node) => {
        const argument = goalArgument(node);
        const text = argument && literalText(argument);
        if (text === undefined) return;
        const line = tree.getLineAndCharacterOfPosition(node.pos).line + 1;
        // Interpolated predicate or binding arguments change an arity; the
        // predicate names are judged by the next test.
        if (
          /(?:requirement_proof_json|symbol_proof_json|coverage_evidence_json|checks:true)\(/.test(
            text,
          )
        ) {
          return;
        }
        goals.push([`${file}:${line}`, text]);
      });
    }
    expect(goals.length).toBeGreaterThan(80);
    expect(
      refused(goals).filter(
        (line) =>
          !(
            OWN_PROCESS_STORES.has(line.split(":")[0] as string) &&
            STORE_REFUSAL.test(line)
          ),
      ),
    ).toEqual([]);
  }, 150_000);

  test("every predicate a client's Prolog text calls is one the guard allows", () => {
    const calls = new Map<string, [string, string, string]>();
    for (const { file, tree } of sent) {
      if (!/\.query\(|runOperationJsonQuery|Goal\b|_QUERY\b/.test(tree.text)) {
        continue;
      }
      walk(tree, (node) => {
        const text = ts.isStringLiteralLike(node)
          ? node.text
          : ts.isTemplateHead(node) ||
              ts.isTemplateMiddle(node) ||
              ts.isTemplateTail(node)
            ? node.text
            : undefined;
        if (text === undefined) return;
        const pattern = /(?<![A-Za-z0-9_])(?:([a-z]\w*):)?([a-z]\w*)\(/g;
        for (const [, module = "", name = ""] of text.matchAll(pattern)) {
          if (NOT_A_CALL[file]?.includes(name)) continue;
          calls.set(`${file} ${module} ${name}`, [file, module, name]);
        }
      });
    }
    const problems = prolog(
      [
        ...[...calls.values()].map(
          ([file, module, name]) =>
            `call_in(${atom(file)}, ${atom(module)}, ${atom(name)}).`,
        ),
        // A bare name that is no predicate is prose or a term's functor.
        `judged('', Name) :- !, ( allowed(Name) -> true ; \\+ predicate_name(Name) ).`,
        "judged(Module, Name) :- client_module(Module), !, qualified(Module, Name).",
        "judged(_, _).",
        "client_module(M) :- core_module(M) ; member(M, [json, sha, rdf_db, kibi_relationships]).",
        "predicate_name(N) :- current_predicate(system:N/_) -> true ; current_predicate(lists:N/_) -> true ; core_module(M), current_predicate(M:N/_) -> true.",
        "allowed(N) :- kibi_goal_guard:builtin(N/_), !.",
        "allowed(N) :- kibi_goal_guard:meta_goal(G, _), nonvar(G), functor(G, N, _), !.",
        "allowed(N) :- memberchk(N, [call, maplist, foldl, include, exclude, use_module]), !.",
        "allowed(N) :- kibi_goal_guard:kibi_module(M), kibi_goal_guard:kibi_export(M, N/_), !.",
        "qualified(M, N) :- between(0, 14, A), ( kibi_goal_guard:qualified_allowed(M, N, A) -> true ; functor(H, N, A), kibi_goal_guard:kibi_meta(M, H, _) ), !.",
      ],
      `forall(call_in(File, Module, Name),
         ( judged(Module, Name) -> true
         ; format("~w calls ~w:~w~n", [File, Module, Name]) ))`,
    );
    expect(calls.size).toBeGreaterThan(200);
    expect(problems).toEqual([]);
  }, 150_000);

  test("every call site that builds its goal is listed", () => {
    const sites: Record<string, number> = {};
    for (const { file, tree } of sent) {
      walk(tree, (node) => {
        const argument = goalArgument(node);
        if (!argument || literalText(argument) !== undefined) return;
        const key = `${file.replace("packages/", "")} ${enclosingName(node)}`;
        sites[key] = (sites[key] ?? 0) + 1;
      });
    }
    expect(sites).toEqual(BUILT_GOAL_SITES);
  });

  test("the goals the builders build pass the guard", async () => {
    const goals = await builtGoals();
    expect(
      refused(goals.map((goal, at) => [`built goal ${at}: ${goal}`, goal])),
    ).toEqual([]);
  }, 150_000);
});
