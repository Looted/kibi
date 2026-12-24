import assert from "node:assert";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";
import { pathToFileURL } from "node:url";
import {
  type TestSandbox,
  checkPrologAvailable,
  createSandbox,
  exactBranchStorePath,
  kibi,
  packAll,
} from "./helpers.js";

const RUN_NODE_TEST_SUITE =
  typeof (globalThis as { Bun?: unknown }).Bun === "undefined";

/**
 * E2E: the test obligations the installed engine derives from a requirement
 * the installed CLI wrote. A forbidden state transition is covered only by a
 * non-draft scenario of that requirement that expects the rejection and
 * assumes a fact stating the reversed pair. A numeric boundary, a pair of
 * boundaries and a string class are covered by the values a scenario assumes
 * and by no others.
 */
if (RUN_NODE_TEST_SUITE) {
  describe("E2E: derived test obligations", { timeout: 600000 }, () => {
    let sandbox: TestSandbox;
    let hasProlog = false;

    async function upsert(entity: Record<string, unknown>): Promise<void> {
      const input = join(sandbox.baseDir, `${String(entity.id)}.json`);
      writeFileSync(input, JSON.stringify(entity));
      const run = await kibi(sandbox, ["upsert", "--input", input]);
      assert.strictEqual(run.exitCode, 0, `${run.stdout}\n${run.stderr}`);
    }

    const RULE = "A job under review must never reopen.";
    // The one claim of that sentence, as the installed advisor keys it.
    const CLAIM = {
      claim_key: "CLAIM-1D2267B4C1E337CB",
      claim_text: "A job under review must never reopen",
    };

    const transition = (id: string, pair: string) => ({
      type: "fact",
      id,
      properties: {
        title: `Job transition ${pair}`,
        status: "active",
        fact_kind: "property_value",
        subject_key: "job.lifecycle",
        property_key: "transitions",
        operator: id === "FACT-JOB-SUBMIT" ? "eq" : "includes",
        value_type: "set",
        value_set: [pair],
        ...(id === "FACT-JOB-SUBMIT" ? CLAIM : {}),
      },
      document: { body: "A state change of a job." },
    });

    const requirement = (id: string, subject: string) => ({
      type: "req",
      id,
      properties: { title: subject, status: "open" },
      document: { body: subject },
      why: "Reason not stated",
    });

    const scenario = (
      id: string,
      status: string,
      expects: string,
      requirementId: string,
      assumes: boolean,
    ) => ({
      type: "scenario",
      id,
      properties: { title: id, status, expects },
      document: { body: "A reopening of a job under review." },
      relationships: [
        ...(assumes
          ? [{ type: "assumes", from: id, to: "FACT-JOB-REOPEN" }]
          : []),
      ],
      requirementId,
    });

    async function addScenario(
      ...args: Parameters<typeof scenario>
    ): Promise<void> {
      const { requirementId, ...entity } = scenario(...args);
      await upsert(entity);
      await upsert({
        type: "req",
        id: requirementId,
        properties: {},
        relationships: [
          { type: "specified_by", from: requirementId, to: entity.id },
        ],
      });
    }

    type Obligation = {
      generator: string;
      description: string;
      predicted: string;
      propertyKey?: string;
      coverage: string;
      scenarios: string[];
    };

    /** The obligations the installed engine derives for one requirement. */
    async function derive(
      entityId: string,
      dimension: string,
    ): Promise<Obligation[]> {
      // The CLI's own engine holds the branch store; let go of it first.
      const stopped = await kibi(sandbox, ["engine", "stop"]);
      assert.strictEqual(stopped.exitCode, 0, stopped.stderr);
      const { PrologProcess } = await import(
        pathToFileURL(
          join(
            sandbox.npmPrefix,
            "node_modules/@getkibi/cli/dist/public/prolog/index.js",
          ),
        ).href
      );
      const prolog = new PrologProcess({ oneShot: false });
      try {
        await prolog.start();
        const store = exactBranchStorePath(sandbox.repoDir, "develop");
        const attached = await prolog.query(`kb_attach('${store}')`);
        assert.ok(attached.success, JSON.stringify(attached));
        const response = await prolog.rpc("derive_obligations", {
          entityId,
          dimensions: [dimension],
        });
        assert.ok(response.ok, JSON.stringify(response));
        return response.result.obligations;
      } finally {
        await prolog.terminate();
      }
    }

    /** The forbidden-transition obligation of the job requirement. */
    async function forbiddenTransition(): Promise<{
      coverage: string;
      scenarios: string[];
    }> {
      const found = (await derive("REQ-JOB", "state_order")).find(
        (o) => o.generator === "state_forbidden_transition",
      );
      assert.ok(found);
      return { coverage: found.coverage, scenarios: found.scenarios };
    }

    before(
      async () => {
        hasProlog = checkPrologAvailable();
        assert.ok(hasProlog, "SWI-Prolog is required to derive obligations");
        const tarballs = await packAll();
        sandbox = createSandbox();
        await sandbox.install(tarballs);
        await sandbox.initGitRepo();
        await kibi(sandbox, ["init"]);
        await upsert(transition("FACT-JOB-SUBMIT", "open -> in-review"));
        await upsert(transition("FACT-JOB-REOPEN", "in-review -> open"));
        await upsert(requirement("REQ-OTHER", "Another job lifecycle."));
        await upsert({
          ...requirement("REQ-JOB", RULE),
          properties: {
            title: "Reviews are not reopened",
            status: "open",
            semantic_text: RULE,
            semantic_inventory_version: "kibi.semantic-inventory.v1",
            semantic_source_field: "semantic_text",
            semantic_source_hash:
              "d1a804a0e1bff3f54696d8521b8c27466c6a04aa510b9bec3ffdf99aa4fffbfe",
            semantic_inventory: [
              {
                ...CLAIM,
                role: "normative",
                status: "modeled",
                span: { start: 0, end: 36 },
              },
            ],
            logic_claims: [CLAIM.claim_key],
          },
          relationships: [
            {
              type: "requires_property",
              from: "REQ-JOB",
              to: "FACT-JOB-SUBMIT",
            },
          ],
        });
      },
      { timeout: 600000 },
    );

    after(async () => {
      await sandbox?.cleanup();
    });

    it("counts no scenario that does not state the reversed pair as a rejection of this requirement", async () => {
      await addScenario(
        "SCEN-NO-VALUES",
        "active",
        "rejection",
        "REQ-JOB",
        false,
      );
      await addScenario("SCEN-DRAFT", "draft", "rejection", "REQ-JOB", true);
      await addScenario("SCEN-ALLOWED", "active", "success", "REQ-JOB", true);
      await addScenario(
        "SCEN-ELSEWHERE",
        "active",
        "rejection",
        "REQ-OTHER",
        true,
      );
      assert.deepStrictEqual(await forbiddenTransition(), {
        coverage: "uncovered",
        scenarios: [],
      });
    });

    it("counts the scenario that states the pair and expects the rejection", async () => {
      await addScenario("SCEN-REOPEN", "active", "rejection", "REQ-JOB", true);
      assert.deepStrictEqual(await forbiddenTransition(), {
        coverage: "covered",
        scenarios: ["SCEN-REOPEN"],
      });
    });

    const RETRY =
      "A job must retry at most 3 times. A job retry must take at most 30 seconds. The retry role must be admin.";
    // The three claims of that text, as the installed advisor keys them.
    const RETRY_CLAIMS = [
      {
        claim_key: "CLAIM-5378AE5149701CE7",
        claim_text: "A job must retry at most 3 times",
        span: { start: 0, end: 32 },
      },
      {
        claim_key: "CLAIM-8B7F1782E1E011CF",
        claim_text: "A job retry must take at most 30 seconds",
        span: { start: 34, end: 74 },
      },
      {
        claim_key: "CLAIM-730410D1707D6FC6",
        claim_text: "The retry role must be admin",
        span: { start: 76, end: 104 },
      },
    ];

    const value = (
      id: string,
      subject: string,
      property: string,
      operator: string,
      stated: number | string,
      claim?: { claim_key: string; claim_text: string },
    ) => ({
      type: "fact",
      id,
      properties: {
        title: `${subject}.${property} ${operator} ${JSON.stringify(stated)}`,
        status: "active",
        fact_kind: "property_value",
        subject_key: subject,
        property_key: property,
        operator,
        ...(typeof stated === "number"
          ? { value_type: "int", value_int: stated }
          : { value_type: "string", value_string: stated }),
        ...(claim
          ? { claim_key: claim.claim_key, claim_text: claim.claim_text }
          : {}),
      },
      document: { body: "A value of the retry policy." },
    });

    /** Each obligation that some scenario covers, and the scenarios. */
    const covered = (obligations: Obligation[]) =>
      obligations
        .filter((o) => o.coverage === "covered")
        .map((o) => [o.generator, o.predicted, o.propertyKey, o.scenarios]);

    it("counts a boundary, a pair and a string class from the assumed values only", async () => {
      const subject = "job.retry";
      const [attempts, seconds, role] = RETRY_CLAIMS;
      for (const fact of [
        value("FACT-RETRY-MAX", subject, "attempts", "lte", 3, attempts),
        value("FACT-RETRY-WAIT", subject, "seconds", "lte", 30, seconds),
        value("FACT-RETRY-ROLE", subject, "role", "eq", "admin", role),
        value("FACT-ATTEMPTS-4", subject, "attempts", "eq", 4),
        value("FACT-SECONDS-31", subject, "seconds", "eq", 31),
        value("FACT-ROLE-BLANK", subject, "role", "eq", "   "),
      ]) {
        await upsert(fact);
      }
      await upsert({
        ...requirement("REQ-RETRY", RETRY),
        properties: {
          title: "Job retries are bounded",
          status: "open",
          semantic_text: RETRY,
          semantic_inventory_version: "kibi.semantic-inventory.v1",
          semantic_source_field: "semantic_text",
          semantic_source_hash:
            "bed7c694105bbf8cfdc36b4c6c43ad1deedb7c4794d7d0b6cb20aea291196265",
          semantic_inventory: RETRY_CLAIMS.map((claim) => ({
            ...claim,
            role: "normative",
            status: "modeled",
          })),
          logic_claims: RETRY_CLAIMS.map((claim) => claim.claim_key),
        },
        relationships: [
          "FACT-RETRY-MAX",
          "FACT-RETRY-WAIT",
          "FACT-RETRY-ROLE",
        ].map((to) => ({ type: "requires_property", from: "REQ-RETRY", to })),
      });

      const before = [
        ...(await derive("REQ-RETRY", "numeric_boundary")),
        ...(await derive("REQ-RETRY", "pairwise")),
        ...(await derive("REQ-RETRY", "string_regex")),
      ];
      assert.strictEqual(before.length, 15, JSON.stringify(before));
      assert.deepStrictEqual(covered(before), []);

      await upsert({
        type: "scenario",
        id: "SCEN-RETRY-REFUSED",
        properties: {
          title: "A retry past both bounds by a blank role is refused",
          status: "active",
          expects: "rejection",
        },
        document: { body: "Four attempts, 31 seconds, a blank role." },
        relationships: [
          "FACT-ATTEMPTS-4",
          "FACT-SECONDS-31",
          "FACT-ROLE-BLANK",
        ].map((to) => ({ type: "assumes", from: "SCEN-RETRY-REFUSED", to })),
      });
      await upsert({
        type: "req",
        id: "REQ-RETRY",
        properties: {},
        relationships: [
          {
            type: "specified_by",
            from: "REQ-RETRY",
            to: "SCEN-RETRY-REFUSED",
          },
        ],
      });

      const scenarios = ["SCEN-RETRY-REFUSED"];
      assert.deepStrictEqual(
        covered(await derive("REQ-RETRY", "numeric_boundary")).sort(),
        [
          ["boundary", "rejection", "attempts", scenarios],
          ["boundary", "rejection", "seconds", scenarios],
        ],
      );
      // Of the four pairs, the one with both bounds passed.
      const pairs = await derive("REQ-RETRY", "pairwise");
      assert.strictEqual(pairs.length, 4, JSON.stringify(pairs));
      assert.deepStrictEqual(
        pairs.filter((o) => o.coverage === "covered").length,
        1,
        JSON.stringify(pairs),
      );
      assert.match(
        pairs.find((o) => o.coverage === "covered")?.description ?? "",
        /attempts gt 3\) AND \(job\.retry\.seconds gt 30\)/,
      );
      assert.deepStrictEqual(
        covered(await derive("REQ-RETRY", "string_regex")),
        [["string_whitespace", "rejection", "role", scenarios]],
      );
    });

    it("counts a scenario that exercises one MC/DC flip for that flip only", async () => {
      const user = (name: string) => ({
        kind: "atom",
        name,
        args: [{ kind: "var", name: "U", type: "user" }],
      });
      const input = join(sandbox.baseDir, "access-model.json");
      writeFileSync(
        input,
        JSON.stringify({
          mode: "requirement",
          requirementId: "REQ-ACCESS",
          text: "An authenticated and active user may access the page.",
          logic: {
            version: "kibi.logic.v1",
            kind: "rule",
            modality: "permit",
            head: user("access"),
            body: {
              kind: "all",
              items: [user("authenticated"), user("active")],
            },
            exceptions: [user("suspended")],
            variables: [{ name: "U", type: "user" }],
          },
        }),
      );
      const modeled = await kibi(sandbox, ["model", "--input", input]);
      assert.strictEqual(modeled.exitCode, 0, modeled.stderr);
      for (const step of JSON.parse(modeled.stdout).data.applyPlan) {
        const { source: _source, ...properties } = step.properties;
        await upsert({
          ...step,
          properties,
          ...(step.type === "req" ? { why: "Reason not stated" } : {}),
        });
      }
      for (const [id, name, polarity] of [
        ["FACT-NOT-AUTHENTICATED", "authenticated", "deny"],
        ["FACT-ACTIVE", "active", "assert"],
      ]) {
        await upsert({
          type: "fact",
          id,
          properties: {
            title: `${name} ${polarity}`,
            status: "active",
            fact_kind: "predicate",
            predicate_name: name,
            predicate_args: ["ann"],
            polarity,
            canonical_key: `${name}(ann)#${polarity}`,
          },
          document: { body: "A state of one user." },
        });
      }
      await upsert({
        type: "scenario",
        id: "SCEN-ANONYMOUS",
        properties: {
          title: "An anonymous active user is refused",
          status: "active",
          expects: "rejection",
        },
        document: { body: "An active user who is not authenticated." },
        relationships: [
          {
            type: "assumes",
            from: "SCEN-ANONYMOUS",
            to: "FACT-NOT-AUTHENTICATED",
          },
          { type: "assumes", from: "SCEN-ANONYMOUS", to: "FACT-ACTIVE" },
        ],
      });
      await upsert({
        type: "req",
        id: "REQ-ACCESS",
        properties: {},
        relationships: [
          { type: "specified_by", from: "REQ-ACCESS", to: "SCEN-ANONYMOUS" },
        ],
      });

      const obligations = await derive("REQ-ACCESS", "logic_mcdc");
      const flips = obligations.filter((o) => o.coverage === "covered");
      assert.strictEqual(obligations.length, 4, JSON.stringify(obligations));
      assert.strictEqual(flips.length, 1, JSON.stringify(obligations));
      assert.strictEqual(flips[0]?.generator, "mcdc_clause_flip");
      assert.match(flips[0]?.description ?? "", /authenticated\/1 = false/);
    });
  });
}
