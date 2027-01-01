import { describe, expect, test } from "bun:test";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { extractRequirementClaim } from "../../src/operations/modeling/requirement-modeler.js";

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
      expect(expiry.claim).toMatchObject({
        subjectKey: "Session lifetime",
        propertyKey: "expire after 30 minutes of idle time",
        operator: "polarity",
        value: "require",
      });
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  }, 20_000);

  test("model-requirement extracts modal-bounded lte limits, numeric units, and exact identifiers", async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), "kibi-model-typed-"));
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
      const atMost = await run({
        text: "The queue must hold at most 10 MB.",
        source: "docs/policy.md",
      });
      expect(atMost.extractionMode).toBe("heuristic");
      expect(atMost.writeSet.isStrict).toBe(true);
      expect(atMost.claim).toMatchObject({
        subjectKey: "queue",
        propertyKey: "hold_size",
        operator: "lte",
        value: 10,
        unit: "MB",
      });

      const counted = await run({
        text: "Users must keep at most 3 sessions.",
        source: "docs/policy.md",
      });
      // The advisor's generic count shape is not taken by the modeler.
      expect(counted.claim.operator).toBe("polarity");

      const advisorInput = path.join(root, "advisor.json");
      await writeFile(
        advisorInput,
        JSON.stringify({ text: "Users must keep at most 3 sessions." }),
      );
      const advisor = Bun.spawnSync(
        ["bun", "run", BIN, "semantic-advisor", "--input", advisorInput],
        { cwd: root },
      );
      expect(advisor.exitCode, advisor.stderr.toString()).toBe(0);
      expect(
        JSON.parse(advisor.stdout.toString()).data.receipt.suggestions[0].claim,
      ).toMatchObject({
        subject_key: "user.session",
        property_key: "count",
        operator: "lte",
        value_int: 3,
      });

      for (const size of ["64 KB", "20 Mb"]) {
        const ambiguous = await run({
          text: `The cache size must be at most ${size}.`,
          source: "docs/policy.md",
        });
        expect(ambiguous.claim.operator).toBe("polarity");
      }

      const withUnit = await run({
        text: "The scoped output budget shall be 24,000 characters.",
        source: "docs/policy.md",
      });
      expect(withUnit.claim).toMatchObject({
        propertyKey: "output_budget_chars",
        operator: "eq",
        value: 24000,
        unit: "characters",
      });
      expect(withUnit.writeSet.propertyFact.properties.unit).toBe("characters");

      const exactId = await run({
        text: "The Jev model must default to jev-latest.",
        source: "docs/policy.md",
      });
      expect(exactId.claim).toMatchObject({
        subjectKey: "jev.model",
        propertyKey: "default_model",
        operator: "eq",
        value: "jev-latest",
      });

      const reportedCode = await run({
        text: "A superseded firm decision shall be reported as decision-firm-superseded.",
        source: "docs/policy.md",
      });
      expect(reportedCode.claim).toMatchObject({
        subjectKey: "superseded.firm.decision",
        propertyKey: "reported_code",
        operator: "eq",
        value: "decision-firm-superseded",
      });

      const negatedBound = await run({
        text: "The queue must not hold at most 5 jobs.",
        source: "docs/policy.md",
      });
      expect(negatedBound.claim.operator).not.toBe("lte");

      const midConditional = await run({
        text: "An edit snippet shall be shown whole when it is at most 1,200 characters.",
        source: "docs/policy.md",
      });
      expect(midConditional.claim.operator).not.toBe("lte");
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  }, 20_000);

  test("states no typed claim for a condition, a description or a trailing zero", async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), "kibi-model-abstain-"));
    const run = async (command: string, payload: object) => {
      const inputPath = path.join(root, "in.json");
      await writeFile(inputPath, JSON.stringify(payload));
      const proc = Bun.spawnSync(
        ["bun", "run", BIN, command, "--input", inputPath],
        { cwd: root },
      );
      expect(proc.exitCode, proc.stderr.toString()).toBe(0);
      return proc.stdout.toString();
    };

    try {
      for (const text of [
        "If the cache is cold, the API must return within 500 ms.",
        "In tests, the request timeout must be at most 90 seconds.",
        "During startup the queue must hold at most 512 MB.",
        "The command must be non-interactive.",
        "The Python interpreter must be 3.10.",
        "On failure, the exit code must be 1.",
        "Typically the request timeout must be 30 seconds.",
        "The server must be IPv6-ready.",
      ]) {
        const modeled = await run("model-requirement", {
          text,
          source: "docs/policy.md",
        });
        expect(JSON.parse(modeled).data.claim.operator, text).toBe("polarity");
        // The shapes that predate the typed rules still read their own claims.
        if (/^(?:If|In) /.test(text)) continue;
        const advised = await run("semantic-advisor", { text });
        expect(advised, text).not.toContain('"property_key"');
      }
      // The same check does see a typed claim the advisor makes.
      expect(
        await run("semantic-advisor", {
          text: "The request timeout must be at most 90 seconds.",
        }),
      ).toContain('"property_key"');
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  }, 120_000);

  /** A fresh KB holding two documents, and a way to model and upsert into it. */
  const withKb = async (
    run: (
      upsertAll: (text: string, source: string) => Promise<string>,
    ) => Promise<void>,
  ) => {
    const root = await mkdtemp(path.join(os.tmpdir(), "kibi-model-units-"));
    const spawn = (command: string[]) => Bun.spawnSync(command, { cwd: root });
    const kibi = async (args: string[], payload?: unknown) => {
      if (payload !== undefined) {
        await writeFile(path.join(root, "in.json"), JSON.stringify(payload));
      }
      return spawn(["bun", "run", BIN, ...args]);
    };
    const upsertAll = async (text: string, source: string) => {
      const modeled = await kibi(["model-requirement", "--input", "in.json"], {
        text,
        source,
      });
      expect(modeled.exitCode, modeled.stderr.toString()).toBe(0);
      const results: string[] = [];
      for (const entry of JSON.parse(modeled.stdout.toString()).data
        .applyPlan) {
        const written = await kibi(["upsert", "--input", "in.json"], entry);
        const output = JSON.parse(written.stdout.toString());
        results.push(output.error?.message ?? output.status);
      }
      return results.join("\n");
    };

    try {
      await mkdir(path.join(root, "docs"));
      await writeFile(path.join(root, "docs", "a.md"), "a\n");
      await writeFile(path.join(root, "docs", "b.md"), "b\n");
      spawn(["git", "init", "-q"]);
      spawn(["git", "add", "."]);
      spawn([
        "git",
        "-c",
        "user.name=t",
        "-c",
        "user.email=t@t",
        "commit",
        "-qm",
        "init",
      ]);
      const initialized = await kibi([
        "init",
        "--no-hooks",
        "--no-agent-instructions",
        "--no-prepare-hooks",
      ]);
      expect(initialized.exitCode, initialized.stderr.toString()).toBe(0);

      await run(upsertAll);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  };

  test("upsert refuses a time bound that contradicts one in another unit", async () => {
    await withKb(async (upsertAll) => {
      const first = await upsertAll(
        "The request timeout must be at most 30 seconds.",
        "docs/a.md",
      );
      expect(first).not.toContain("Contradiction");
      const second = await upsertAll(
        "The request timeout must be at least 60000 ms.",
        "docs/b.md",
      );
      expect(second).toContain("Value conflict on request.timeout.timeout");
    });
  }, 180_000);

  test("upsert accepts two hyphenated qualities of one subject", async () => {
    await withKb(async (upsertAll) => {
      const first = await upsertAll(
        "The server must be IPv6-ready.",
        "docs/a.md",
      );
      expect(first).not.toContain("Contradiction");
      const second = await upsertAll(
        "The server must be SOC2-compliant.",
        "docs/b.md",
      );
      expect(second).not.toContain("Contradiction");
    });
  }, 180_000);

  test("upsert accepts two qualities of one file name noun", async () => {
    await withKb(async (upsertAll) => {
      for (const [text, source] of [
        ["The backup file must be AES-256-encrypted.", "docs/a.md"],
        ["The backup file must be SHA256-verified.", "docs/b.md"],
      ] as const)
        expect(await upsertAll(text, source)).not.toContain("Contradiction");
    });
  }, 180_000);

  test("upsert stores no admins bound under a key made of its scope", async () => {
    const texts = [
      "The session timeout for admins must be 15 minutes.",
      "The admin session timeout must be 30 minutes.",
    ] as const;
    // The scoped sentence keeps its polarity claim, so no typed fact under
    // "session.timeout.for.admin" stands beside the one it disagrees with.
    expect(
      extractRequirementClaim({ text: texts[0], source: "docs/a.md" }).claim,
    ).toMatchObject({
      operator: "polarity",
      subjectKey: "session timeout for admins",
    });
    await withKb(async (upsertAll) => {
      expect(await upsertAll(texts[0], "docs/a.md")).not.toContain("error");
      expect(await upsertAll(texts[1], "docs/b.md")).not.toContain("error");
    });
  }, 180_000);

  test("upsert stores no size under a key made of a qualifier", async () => {
    const text = "The maximum file size allowed must be 25 MB.";
    expect(
      extractRequirementClaim({ text, source: "docs/a.md" }).claim,
    ).toMatchObject({
      operator: "polarity",
      subjectKey: "maximum file size allowed",
    });
    await withKb(async (upsertAll) => {
      expect(await upsertAll(text, "docs/a.md")).not.toContain("error");
      expect(
        await upsertAll("The maximum file size must be 50 MB.", "docs/b.md"),
      ).not.toContain("error");
    });
  }, 180_000);

  test("upsert takes a version pattern beside a release tag", async () => {
    await withKb(async (upsertAll) => {
      expect(
        await upsertAll(
          "The release tag must be vMAJOR.MINOR.PATCH.",
          "docs/a.md",
        ),
      ).not.toContain("error");
      expect(
        await upsertAll("The release tag must be v2.1.0.", "docs/b.md"),
      ).not.toContain("conflict");
    });
  }, 180_000);

  test("upsert takes a tag pattern beside a release tag", async () => {
    await withKb(async (upsertAll) => {
      expect(
        await upsertAll("The git tag must be release-X.Y.Z.", "docs/a.md"),
      ).not.toContain("error");
      expect(
        await upsertAll("The git tag must be release-2.1.0.", "docs/b.md"),
      ).not.toContain("conflict");
    });
  }, 180_000);

  test("upsert takes a version wildcard beside a release", async () => {
    await withKb(async (upsertAll) => {
      expect(
        await upsertAll("The Node.js version must be 20.x.", "docs/a.md"),
      ).not.toContain("error");
      expect(
        await upsertAll("The Node.js version must be 20.11.1.", "docs/b.md"),
      ).not.toContain("conflict");
    });
  }, 180_000);

  test("upsert takes a timestamp pattern beside a migration file", async () => {
    await withKb(async (upsertAll) => {
      expect(
        await upsertAll(
          "The migration file name must be YYYYMMDDHHMMSS_create_users.rb.",
          "docs/a.md",
        ),
      ).not.toContain("error");
      expect(
        await upsertAll(
          "The migration file name must be 20240101120000_create_users.rb.",
          "docs/b.md",
        ),
      ).not.toContain("conflict");
    });
  }, 180_000);

  test("upsert takes an image pattern beside an image", async () => {
    await withKb(async (upsertAll) => {
      expect(
        await upsertAll(
          "The Docker image must be ghcr.io/kibi/cli:VERSION.",
          "docs/a.md",
        ),
      ).not.toContain("error");
      expect(
        await upsertAll(
          "The Docker image must be ghcr.io/kibi/cli:2.48.0.",
          "docs/b.md",
        ),
      ).not.toContain("conflict");
    });
  }, 180_000);

  test("upsert takes a log pattern beside a log file", async () => {
    await withKb(async (upsertAll) => {
      expect(
        await upsertAll("The log file must be app-ENV-1.log.", "docs/a.md"),
      ).not.toContain("error");
      expect(
        await upsertAll("The log file must be app-prod-1.log.", "docs/b.md"),
      ).not.toContain("conflict");
    });
  }, 180_000);

  test("upsert compares bounded sizes of one verb only", async () => {
    await withKb(async (upsertAll) => {
      const held = await upsertAll(
        "The cache must hold at most 100 MB.",
        "docs/a.md",
      );
      expect(held).not.toContain("Contradiction");
      const evicted = await upsertAll(
        "The cache must evict at least 500 MB.",
        "docs/b.md",
      );
      expect(evicted).not.toContain("Contradiction");
      const clash = await upsertAll(
        "The cache must hold at least 200 megabytes.",
        "docs/b.md",
      );
      expect(clash).toContain("Value conflict on cache.hold_size");
    });
  }, 180_000);
});
