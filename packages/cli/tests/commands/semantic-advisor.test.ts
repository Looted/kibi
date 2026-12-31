import { describe, expect, test } from "bun:test";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

const BIN = path.resolve(import.meta.dir, "../../bin/kibi");

describe("semantic-advisor --input", () => {
  test("accepts exact MCP-shaped JSON and rejects blank text", async () => {
    // Given: one valid and one invalid JSON input file.
    const root = await mkdtemp(
      path.join(os.tmpdir(), "kibi-semantic-command-"),
    );
    const validPath = path.join(root, "valid.json");
    const invalidPath = path.join(root, "invalid.json");
    await writeFile(
      validPath,
      JSON.stringify({ text: "Customer data must be retained for 7 years." }),
    );
    await writeFile(invalidPath, JSON.stringify({ text: "   " }));

    try {
      // When: both inputs are sent through the dedicated command.
      const valid = Bun.spawnSync(
        ["bun", "run", BIN, "semantic-advisor", "--input", validPath],
        {
          cwd: root,
        },
      );
      const invalid = Bun.spawnSync(
        ["bun", "run", BIN, "semantic-advisor", "--input", invalidPath],
        { cwd: root },
      );

      // Then: success is JSON-only and invalid business input exits 2.
      expect(valid.exitCode, valid.stderr.toString()).toBe(0);
      expect(
        JSON.parse(valid.stdout.toString()).data.receipt.suggestions[0],
      ).toMatchObject({
        kind: "strict_property",
        claim: { property_key: "retention_years", value_int: 7 },
      });
      expect(invalid.exitCode).toBe(2);
      const invalidEnvelope = JSON.parse(invalid.stdout.toString());
      expect(invalidEnvelope).toMatchObject({
        kibiProtocol: 1,
        operation: "kb_semantic_advisor",
        status: "error",
        error: { code: "VALIDATION_FAILED", retryable: false },
      });
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  test("ignores bare numeric references and question cues while flagging modal-free normative prose", async () => {
    const root = await mkdtemp(
      path.join(os.tmpdir(), "kibi-semantic-signals-"),
    );
    const run = async (text: string) => {
      const inputPath = path.join(root, "in.json");
      await writeFile(inputPath, JSON.stringify({ text }));
      const proc = Bun.spawnSync(
        ["bun", "run", BIN, "semantic-advisor", "--input", inputPath],
        { cwd: root },
      );
      expect(proc.exitCode, proc.stderr.toString()).toBe(0);
      return JSON.parse(proc.stdout.toString()).data.receipt;
    };

    try {
      const bareRef = await run(
        "Missing documents return 404 on the v1 endpoint (see #1099).",
      );
      expect(
        bareRef.signals.some(
          (s: { kind: string }) => s.kind === "numeric_cardinality",
        ),
      ).toBe(false);

      const question = await run("Does the cache never evict pinned entries?");
      expect(
        question.signals.some(
          (s: { kind: string }) => s.kind === "normative_modal",
        ),
      ).toBe(false);

      const modalFree = await run(
        "Responses always include a request identifier.",
      );
      expect(
        modalFree.signals.some(
          (s: { kind: string }) => s.kind === "normative_modal",
        ),
      ).toBe(true);

      const modalNumeric = await run("The KB manifest version shall be 1.");
      expect(
        modalNumeric.signals.some(
          (s: { kind: string }) => s.kind === "numeric_cardinality",
        ),
      ).toBe(true);

      const versionBound = await run(
        "Kibi must reject a runtime older than version 9.0.",
      );
      expect(
        versionBound.signals.some(
          (s: { kind: string }) => s.kind === "numeric_threshold",
        ),
      ).toBe(true);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  test("keeps dimensions, plurals, arrows, dotted schema versions, and `one of` out of the strict lane", async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), "kibi-semantic-lanes-"));
    const run = async (text: string) => {
      const inputPath = path.join(root, "in.json");
      await writeFile(inputPath, JSON.stringify({ text }));
      const proc = Bun.spawnSync(
        ["bun", "run", BIN, "semantic-advisor", "--input", inputPath],
        { cwd: root },
      );
      expect(proc.exitCode, proc.stderr.toString()).toBe(0);
      return JSON.parse(proc.stdout.toString()).data.receipt;
    };

    try {
      for (const [text, lane] of [
        ["Render 3D models.", "none"],
        ["Handle 400s and 500s gracefully.", "none"],
        ["Missing documents -> 404.", "none"],
        ["Map input => 0 when absent.", "predicate"],
        ["Schema version 2.0 replaced the header.", "none"],
        ["The key must be one of the configured values.", "observation_review"],
        ["The timeout must be 30s.", "strict_property"],
      ] as const) {
        expect((await run(text)).candidate_lane, text).toBe(lane);
      }

      const membership = await run(
        "The key must be one of the configured values.",
      );
      expect(
        membership.ambiguity_witnesses.map(
          (witness: { evidence: string }) => witness.evidence,
        ),
      ).not.toContain("must be one");
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  }, 60_000);

  test("model-requirement states no expiry value for a negated or permissive expiry", async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), "kibi-model-expiry-"));
    const run = async (text: string) => {
      const inputPath = path.join(root, "in.json");
      await writeFile(
        inputPath,
        JSON.stringify({ text, source: "docs/policy.md" }),
      );
      const proc = Bun.spawnSync(
        ["bun", "run", BIN, "model-requirement", "--input", inputPath],
        { cwd: root },
      );
      expect(proc.exitCode, proc.stderr.toString()).toBe(0);
      return JSON.parse(proc.stdout.toString()).data.claim;
    };

    try {
      expect(
        await run("Session tokens must not expire after 30 minutes."),
      ).toMatchObject({ operator: "polarity", value: "forbid" });
      for (const text of [
        "Sessions should never expire after 30 minutes.",
        "API keys cannot expire after 90 days.",
        "Sessions may expire after 30 minutes.",
        "Sessions do not expire after 30 minutes.",
      ]) {
        const claim = await run(text);
        expect(claim.propertyKey, text).not.toStartWith("expiry_");
        expect(claim.subjectKey, text).not.toMatch(
          /\.(?:must|should|may|cannot|do|not|never)\b/,
        );
      }
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  }, 60_000);

  test("suggests a strict property for a plain count", async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), "kibi-semantic-count-"));
    try {
      for (const text of [
        "Keep 3 backups.",
        "Allow 5 concurrent uploads.",
        "Run 3 workers.",
        "Each tenant may have 10 projects.",
        "A team must have 2 reviewers.",
        "Limit each user to 100 calls per minute.",
        "Each pull request requires 1 approval.",
        "Each pull request requires one approval.",
        "Every service needs 1 owner.",
        "Each job gets 1 retry.",
        "Keep 1 backup.",
      ]) {
        const inputPath = path.join(root, "in.json");
        await writeFile(inputPath, JSON.stringify({ text }));
        const proc = Bun.spawnSync(
          ["bun", "run", BIN, "semantic-advisor", "--input", inputPath],
          { cwd: root },
        );
        expect(proc.exitCode, proc.stderr.toString()).toBe(0);
        expect(
          JSON.parse(proc.stdout.toString()).data.receipt.candidate_lane,
          text,
        ).toBe("strict_property");
      }
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  }, 60_000);

  test("ends a count's evidence at the end of its line", async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), "kibi-semantic-line-"));
    try {
      const inputPath = path.join(root, "in.json");
      await writeFile(
        inputPath,
        JSON.stringify({ text: "Pull requests need 2 approvals." }),
      );
      const proc = Bun.spawnSync(
        ["bun", "run", BIN, "semantic-advisor", "--input", inputPath],
        { cwd: root },
      );
      expect(proc.exitCode, proc.stderr.toString()).toBe(0);
      expect(
        JSON.parse(proc.stdout.toString()).data.receipt.signals[0].evidence,
      ).toBe("2 approvals");
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  }, 60_000);

  test("model-requirement keeps conditional and compound expiry sentences out of the strict facts", async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), "kibi-model-compound-"));
    const run = async (text: string) => {
      const inputPath = path.join(root, "in.json");
      await writeFile(
        inputPath,
        JSON.stringify({ text, source: "docs/policy.md" }),
      );
      const proc = Bun.spawnSync(
        ["bun", "run", BIN, "model-requirement", "--input", inputPath],
        { cwd: root },
      );
      expect(proc.exitCode, proc.stderr.toString()).toBe(0);
      return JSON.parse(proc.stdout.toString()).data;
    };
    const warningKinds = (data: { warnings?: { kind: string }[] }) =>
      (data.warnings ?? []).map((warning) => warning.kind);

    try {
      for (const [text, operator, conditional] of [
        ["If MFA is off, sessions expire after 30 minutes.", "eq", true],
        [
          "If MFA is off, sessions must expire after 30 minutes.",
          "polarity",
          true,
        ],
        ["Until the migration ships, tokens expire after 7 days.", "eq", true],
        ["When a user logs out, sessions expire after 0 minutes.", "eq", true],
        ["In staging, sessions expire after 5 minutes.", "eq", false],
        [
          "Guest sessions expire after 30 minutes but admin sessions expire after 8 hours.",
          "eq",
          false,
        ],
        [
          "Sessions expire after 30 minutes and tokens expire after 2 days.",
          "eq",
          false,
        ],
      ] as const) {
        const data = await run(text);
        expect(data.claim.operator, text).toBe(operator);
        expect(data.claim.propertyKey, text).not.toStartWith("expiry_");
        expect(
          warningKinds(data).includes("unresolved_conditional_clause"),
          text,
        ).toBe(conditional);
      }
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  }, 120_000);

  test("model-requirement downgrades long unmatched polarity clauses to fallback while preserving retention and enabled keys", async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), "kibi-model-req-"));
    const run = async (payload: Record<string, unknown>) => {
      const inputPath = path.join(root, "in.json");
      await writeFile(inputPath, JSON.stringify(payload));
      const proc = Bun.spawnSync(
        ["bun", "run", BIN, "model-requirement", "--input", inputPath],
        { cwd: root },
      );
      expect(proc.exitCode, proc.stderr.toString()).toBe(0);
      return JSON.parse(proc.stdout.toString()).data;
    };

    try {
      const longClause = await run({
        text: "Users must export every active report record before archiving.",
        source: "docs/policy.md",
      });
      expect(longClause.extractionMode).toBe("fallback");
      expect(longClause.writeSet.isStrict).toBe(false);

      const retention = await run({
        text: "Logs must be retained for 30 days.",
        source: "docs/policy.md",
      });
      expect(retention.extractionMode).toBe("heuristic");
      expect(retention.writeSet.isStrict).toBe(true);
      expect(retention.claim).toMatchObject({
        subjectKey: "Logs",
        propertyKey: "Retention Days",
        operator: "eq",
        value: 30,
      });

      const enabled = await run({
        text: "The dark mode must be enabled.",
        source: "docs/policy.md",
      });
      expect(enabled.extractionMode).toBe("heuristic");
      expect(enabled.writeSet.isStrict).toBe(true);
      expect(enabled.claim).toMatchObject({
        subjectKey: "dark mode",
        propertyKey: "enabled",
        operator: "bool",
        value: true,
      });

      const expiry = await run({
        text: "Session lifetime must expire after 30 minutes of idle time.",
        source: "docs/policy.md",
      });
      expect(expiry.extractionMode).toBe("heuristic");
      expect(expiry.writeSet.isStrict).toBe(true);
      expect(expiry.claim).toMatchObject({
        subjectKey: "session.lifetime",
        propertyKey: "expiry_minutes",
        operator: "eq",
        value: 30,
      });
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});
