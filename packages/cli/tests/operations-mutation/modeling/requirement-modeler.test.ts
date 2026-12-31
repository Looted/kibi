import { describe, expect, test } from "bun:test";
import { InputError, KbRejection } from "../../../src/cli-errors.js";
import {
  estimateNormativeSignalConfidence,
  extractRequirementClaim,
} from "../../../src/operations/modeling/requirement-modeler.js";
import { detectStrictSuggestion } from "../../../src/operations/semantic-advisor/strict-rules.js";

describe("estimateNormativeSignalConfidence", () => {
  test("scores by modal and heading", () => {
    expect(estimateNormativeSignalConfidence("Logs are kept.")).toBe(0);
    expect(estimateNormativeSignalConfidence("Logs mustn't be kept.")).toBe(0);
    expect(estimateNormativeSignalConfidence("- Logs SHALL be kept.")).toBe(
      0.86,
    );
    expect(estimateNormativeSignalConfidence("Logs must be kept.")).toBe(0.84);
    expect(estimateNormativeSignalConfidence("Logs should be kept.")).toBe(
      0.78,
    );
    expect(estimateNormativeSignalConfidence("Shall logs be kept?")).toBe(0.78);
    expect(estimateNormativeSignalConfidence("Must logs be kept?")).toBe(0.78);
    expect(
      estimateNormativeSignalConfidence("Logs shall be kept.", "Requirements"),
    ).toBe(0.94);
    expect(
      estimateNormativeSignalConfidence(
        "Logs must be kept.",
        "Retention policy",
      ),
    ).toBe(0.92);
    expect(
      estimateNormativeSignalConfidence("Logs should be kept.", "Policies"),
    ).toBe(0.86);
    expect(
      estimateNormativeSignalConfidence("Logs should be kept.", "rule"),
    ).toBe(0.86);
    expect(
      estimateNormativeSignalConfidence("Logs should be kept.", "Rules"),
    ).toBe(0.86);
    expect(
      estimateNormativeSignalConfidence("Logs should be kept.", "requirement"),
    ).toBe(0.86);
    expect(
      estimateNormativeSignalConfidence("Logs should be kept.", "Overview"),
    ).toBe(0.78);
    expect(
      estimateNormativeSignalConfidence("Logs should be kept.", "Rulesets"),
    ).toBe(0.78);
    expect(estimateNormativeSignalConfidence("Logs should be kept.", "")).toBe(
      0.78,
    );
  });
});

function refusal(call: () => unknown): KbRejection {
  try {
    call();
  } catch (error) {
    if (error instanceof KbRejection) return error;
    throw error;
  }
  throw new Error("expected a refusal");
}

describe("extractRequirementClaim refusals are typed rejections", () => {
  const base = {
    text: "x",
    source: "s",
    subjectKey: "a.b",
    propertyKey: "c",
    operator: "eq" as const,
    value: 1,
  };

  test("a missing source is a validation rejection that names the field", () => {
    const error = refusal(() => extractRequirementClaim({ text: "x" }));
    expect(error.code).toBe("VALIDATION_FAILED");
    expect(error.issues).toEqual([{ rule: "required", field: "source" }]);
    expect(error.message).toBe(
      "Requirement modeling failed: provide source or at least one sourceFiles entry",
    );
  });

  test("a partial claim is a validation rejection with a ready retry omitting claim fields", () => {
    const error = refusal(() =>
      extractRequirementClaim({
        ...base,
        subjectKey: "api_key.expiration",
        propertyKey: undefined,
        operator: undefined,
        value: undefined,
      }),
    );
    expect(error.code).toBe("VALIDATION_FAILED");
    expect(error.issues).toEqual([
      { rule: "incomplete_claim", field: "subjectKey" },
    ]);
    expect(error.message).toBe(
      'Requirement modeling failed: subjectKey, propertyKey, operator, and value must all be provided when any extracted claim field is supplied (omit partial claim fields to extract automatically from text, or pass subjectHint to mode: "analyze" / "predicates")',
    );
    expect(error.retry).toStrictEqual({
      operation: "kb_model",
      input: {
        mode: "requirement",
        text: "x",
        source: "s",
      },
      reason:
        "Partial extracted claim fields were omitted so kb_model (mode: requirement) can extract the claim automatically from text.",
    });
    const defaultedSourceError = refusal(() =>
      extractRequirementClaim({
        text: "x",
        source: "mcp://kibi/model-requirement",
        subjectKey: "api_key.expiration",
      }),
    );
    expect(defaultedSourceError.retry?.input).toStrictEqual({
      mode: "requirement",
      text: "x",
    });
    expect("source" in (defaultedSourceError.retry?.input ?? {})).toBe(false);
  });

  test("an operator that does not fit its value is a validation rejection", () => {
    for (const args of [
      { ...base, operator: "includes" as const, value: "a" },
      { ...base, operator: "gte" as const, value: ["a"] },
    ]) {
      const error = refusal(() => extractRequirementClaim(args));
      expect(error.code).toBe("VALIDATION_FAILED");
      expect(error.issues).toEqual([
        { rule: "operator_value_mismatch", field: "operator" },
      ]);
    }
  });
});

describe("extractRequirementClaim sources", () => {
  test("needs a source or a source file", () => {
    expect(() => extractRequirementClaim({ text: "x" })).toThrow(
      /^Requirement modeling failed: provide source or at least one sourceFiles entry$/,
    );
    expect(() =>
      extractRequirementClaim({ text: "x", source: " ", sourceFiles: [] }),
    ).toThrow(/provide source/);
  });

  test("falls back to the first source file", () => {
    const result = extractRequirementClaim({
      text: "Unparseable note",
      sourceFiles: [" b.md", "a.md"],
    });
    expect(result.source).toBe("b.md");
    expect(result.sourceFiles).toStrictEqual(["b.md", "a.md"]);
    expect(result.statement).toBe("Unparseable note");
    expect(result.extractionMode).toBe("fallback");
  });
});

describe("extractRequirementClaim with provided fields", () => {
  const base = {
    text: " Logs are kept ",
    source: " s.md ",
    subjectKey: " log ",
    propertyKey: " retention_days ",
    operator: "eq" as const,
    value: 30,
  };

  test("returns the provided claim", () => {
    expect(
      extractRequirementClaim({
        ...base,
        provenance: " s.md#L1 ",
        confidence: 0.5,
      }),
    ).toStrictEqual({
      statement: "Logs are kept",
      source: "s.md",
      sourceFiles: [],
      claim: {
        source: "s.md",
        subjectKey: "log",
        propertyKey: "retention_days",
        operator: "eq",
        value: 30,
        confidence: 0.5,
        provenance: "s.md#L1",
      },
      extractionMode: "provided",
      extractionWarnings: [],
    });
    expect(extractRequirementClaim(base).claim).toStrictEqual({
      source: "s.md",
      subjectKey: "log",
      propertyKey: "retention_days",
      operator: "eq",
      value: 30,
      confidence: 0.8,
    });
  });

  test.each([
    ["a second line", { subjectKey: "log\nfiles" }, "'subjectKey'"],
    ["an assignment", { propertyKey: "days=30" }, "'propertyKey'"],
    [
      "both",
      { subjectKey: "a\u200bb", propertyKey: "kept\tdays" },
      "'subjectKey' and 'propertyKey'",
    ],
  ])("refuses %s as a key without repeating it", (_, keys, named) => {
    const refused = () => extractRequirementClaim({ ...base, ...keys });
    expect(refused).toThrow(InputError);
    expect(refused).toThrow(
      expect.objectContaining({ code: "VALIDATION_FAILED" }),
    );
    expect(refused).toThrow(
      `${named} must name a key, such as billing.invoice.retention, with no control or format characters and no "=value" part. The value sent is not repeated here.`,
    );
  });

  test("takes a spaced key, which normalizing turns into a fact key", () => {
    expect(
      extractRequirementClaim({
        ...base,
        subjectKey: "Customer Data",
        propertyKey: "Retention Years",
      }).claim,
    ).toMatchObject({
      subjectKey: "Customer Data",
      propertyKey: "Retention Years",
    });
  });

  test.each(["subjectKey", "propertyKey"])(
    "refuses a secret value sent as %s",
    (field) => {
      const secret = ["Zx9vQ2wE", "77kLm"].join("");
      expect(() =>
        extractRequirementClaim({
          ...base,
          [field]: `app.DB_PASSWORD=${secret}`,
        }),
      ).toThrow("CREDENTIAL_VALUE_IN_KNOWLEDGE");
    },
  );

  test("needs every claim field once any is given", () => {
    const message =
      /^Requirement modeling failed: subjectKey, propertyKey, operator, and value must all be provided when any extracted claim field is supplied \(omit partial claim fields to extract automatically from text, or pass subjectHint to mode: "analyze" \/ "predicates"\)$/;
    for (const partial of [
      { subjectKey: undefined },
      { subjectKey: "  " },
      { propertyKey: undefined },
      { propertyKey: " " },
      { operator: undefined },
      { value: undefined },
    ]) {
      expect(() => extractRequirementClaim({ ...base, ...partial })).toThrow(
        message,
      );
    }
    for (const only of [
      { subjectKey: "s" },
      { propertyKey: "p" },
      { operator: "eq" as const },
      { value: 1 },
    ]) {
      expect(() =>
        extractRequirementClaim({ text: "x", source: "s", ...only }),
      ).toThrow(message);
    }
  });

  test("checks set values against set operators", () => {
    for (const operator of ["includes", "subset_of", "excludes"] as const) {
      expect(() =>
        extractRequirementClaim({ ...base, operator, value: "a" }),
      ).toThrow(
        `Requirement modeling failed: operator ${operator} takes a set value (a list of strings)`,
      );
      expect(
        extractRequirementClaim({ ...base, operator, value: ["b", "a"] }).claim
          .value,
      ).toStrictEqual(["a", "b"]);
    }
    expect(
      extractRequirementClaim({ ...base, value: ["a"] }).claim.value,
    ).toStrictEqual(["a"]);
    expect(() =>
      extractRequirementClaim({ ...base, operator: "gte", value: ["a"] }),
    ).toThrow(
      "Requirement modeling failed: a set value takes operator eq, includes, subset_of or excludes, not gte",
    );
  });
});

describe("extractRequirementClaim from prose", () => {
  test("uses the advisor's set claims", () => {
    expect(
      extractRequirementClaim({
        text: "- The export format must be one of csv, json.",
        source: "s.md",
        provenance: "p",
      }),
    ).toStrictEqual({
      statement: "- The export format must be one of csv, json.",
      source: "s.md",
      sourceFiles: [],
      claim: {
        source: "s.md",
        subjectKey: "export.format",
        propertyKey: "allowed_values",
        operator: "eq",
        value: ["csv", "json"],
        confidence: 0.8,
        provenance: "p",
      },
      extractionMode: "heuristic",
      extractionWarnings: [],
    });
  });

  test("uses the advisor's pattern claims", () => {
    expect(
      extractRequirementClaim({
        text: "Order ids must match `^ORD-[0-9]+$`.",
        source: "s.md",
      }).claim,
    ).toStrictEqual({
      source: "s.md",
      subjectKey: "order.ids",
      propertyKey: "format",
      operator: "matches",
      value: "^ORD-[0-9]+$",
      confidence: 0.8,
    });
  });

  test("preserves existing retention and enabled heuristic keys while reusing strict-rules.ts for expiry and typed strict claims including units", () => {
    const retention = extractRequirementClaim({
      text: "Logs must be retained for 30 days.",
      source: "s.md",
    });
    expect(retention.claim).toStrictEqual({
      source: "s.md",
      subjectKey: "Logs",
      propertyKey: "Retention Days",
      operator: "eq",
      value: 30,
      confidence: 0.8,
    });
    expect(retention.extractionMode).toBe("heuristic");

    const expiry = extractRequirementClaim({
      text: "Session lifetime must expire after 30 minutes of idle time.",
      source: "s.md",
    });
    expect(expiry.claim).toStrictEqual({
      source: "s.md",
      subjectKey: "session.lifetime",
      propertyKey: "expiry_minutes",
      operator: "eq",
      value: 30,
      unit: "minutes",
      confidence: 0.8,
    });
    expect(expiry.extractionMode).toBe("heuristic");

    const expiryDeterminer = extractRequirementClaim({
      text: "The session must expire after 15 minutes of inactivity.",
      source: "s.md",
    });
    expect(expiryDeterminer.claim).toStrictEqual({
      source: "s.md",
      subjectKey: "session",
      propertyKey: "expiry_minutes",
      operator: "eq",
      value: 15,
      unit: "minutes",
      confidence: 0.8,
    });

    const enabled = extractRequirementClaim({
      text: "The dark mode must be enabled.",
      source: "s.md",
    });
    expect(enabled.claim).toStrictEqual({
      source: "s.md",
      subjectKey: "dark mode",
      propertyKey: "enabled",
      operator: "bool",
      value: true,
      confidence: 0.8,
    });
    expect(enabled.extractionMode).toBe("heuristic");

    const disabledSpaces = extractRequirementClaim({
      text: "Sync  shall  be  DISABLED",
      source: "s.md",
    });
    expect(disabledSpaces.claim).toStrictEqual({
      source: "s.md",
      subjectKey: "Sync",
      propertyKey: "enabled",
      operator: "bool",
      value: false,
      confidence: 0.8,
    });

    const quantifierDeterminer = extractRequirementClaim({
      text: "Each session must expire after 10 minutes.",
      source: "s.md",
    });
    expect(quantifierDeterminer.claim.subjectKey).toBe("session");

    const everyDeterminer = extractRequirementClaim({
      text: "Every cache must expire after 5 minutes.",
      source: "s.md",
    });
    expect(everyDeterminer.claim.subjectKey).toBe("cache");

    const aDeterminer = extractRequirementClaim({
      text: "A token must expire after 5 minutes.",
      source: "s.md",
    });
    expect(aDeterminer.claim.subjectKey).toBe("token");

    const anDeterminer = extractRequirementClaim({
      text: "An invitation must expire after 24 hours.",
      source: "s.md",
    });
    expect(anDeterminer.claim.subjectKey).toBe("invitation");

    const midDeterminer = extractRequirementClaim({
      text: "Token of a session must expire after 5 minutes.",
      source: "s.md",
    });
    expect(midDeterminer.claim.subjectKey).toBe("token.of.a.session");

    expect(
      extractRequirementClaim({
        text: "The region must be `eu-west-1`.",
        source: "s.md",
      }).claim,
    ).toStrictEqual({
      source: "s.md",
      subjectKey: "region",
      propertyKey: "value",
      operator: "eq",
      value: "eu-west-1",
      confidence: 0.8,
    });

    expect(
      extractRequirementClaim({
        text: "The timeout must be at least 30.",
        source: "s.md",
      }).claim,
    ).toStrictEqual({
      source: "s.md",
      subjectKey: "timeout",
      propertyKey: "value",
      operator: "gte",
      value: 30,
      confidence: 0.8,
    });

    expect(
      extractRequirementClaim({
        text: "The similarity threshold shall be 0.75.",
        source: "s.md",
      }).claim,
    ).toStrictEqual({
      source: "s.md",
      subjectKey: "similarity.threshold",
      propertyKey: "threshold",
      operator: "eq",
      value: 0.75,
      confidence: 0.8,
    });

    expect(
      extractRequirementClaim({
        text: "A logical rule shall hold at most 64 atoms.",
        source: "s.md",
      }).claim,
    ).toStrictEqual({
      source: "s.md",
      subjectKey: "atoms",
      propertyKey: "count",
      operator: "lte",
      value: 64,
      confidence: 0.8,
    });

    expect(
      extractRequirementClaim({
        text: "The Jev timeout must be at least 1 millisecond.",
        source: "s.md",
      }).claim,
    ).toStrictEqual({
      source: "s.md",
      subjectKey: "jev.timeout",
      propertyKey: "timeout_ms",
      operator: "gte",
      value: 1,
      unit: "ms",
      confidence: 0.8,
    });
  });

  test("excludes unanchored generic count claims from strict promotion", () => {
    const result = extractRequirementClaim({
      text: "The cart total must be at least 2 trailing words",
      source: "s.md",
    });
    expect(result.claim).toStrictEqual({
      source: "s.md",
      subjectKey: "cart total",
      propertyKey: "be at least 2 trailing words",
      operator: "polarity",
      value: "require",
      confidence: 0.8,
    });
  });

  test("routes >= 7 token unmatched polarity predicates to fallback", () => {
    const text =
      "Users must export every active report record before archiving.";
    const result = extractRequirementClaim({
      text,
      source: "docs/data-retention.md",
      confidence: 0.9,
    });
    expect(result.extractionMode).toBe("fallback");
    expect(result.claim.confidence).toBe(0.69);
    expect(result.extractionWarnings).toHaveLength(1);
  });

  test("falls back to a review claim", () => {
    const result = extractRequirementClaim({
      text: "Plain note.",
      source: "docs/data-retention.md",
      confidence: 0.9,
    });
    expect(result.claim).toStrictEqual({
      source: "docs/data-retention.md",
      subjectKey: "data retention",
      propertyKey: "statement",
      operator: "eq",
      value: "Plain note.",
      confidence: 0.69,
    });
    expect(result.extractionMode).toBe("fallback");
  });
});

const extracted = (text: string) =>
  extractRequirementClaim({ text, source: "s.md" }).claim;

describe("the advisor and the modeler state the same claim", () => {
  test.each([
    ["The payload size must be at most 10 MB.", "payload.size size_mb lte 10"],
    [
      "The payload size must be at most 10 megabytes.",
      "payload.size size_megabytes lte 10",
    ],
    ["The queue must hold at most 10 MB.", "queue max_mb lte 10"],
    [
      "Every currency in GBP, ILS and ZAR must be ISO-4217.",
      'currency be_iso_4217 includes ["GBP","ILS","ZAR"]',
    ],
    [
      "Every order in draft, pending must have at most 5 items.",
      'order have_at_most_5_items includes ["draft","pending"]',
    ],
    ["Users must keep at most 3 sessions.", "user.session count lte 3"],
    ["Users must keep at most 3 keys.", "keys count lte 3"],
    [
      "Users must keep at most 3 active sessions.",
      "user.session active_count lte 3",
    ],
    ["A logical rule shall hold at most 64 atoms.", "atoms count lte 64"],
    [
      "An edit snippet shall hold at most 1,200 characters.",
      "characters count lte 1200",
    ],
    [
      "An edit snippet shall hold at most 1200 characters.",
      "characters count lte 1200",
    ],
    ["The palette must have exactly 3 colors.", "colors count eq 3"],
    [
      "Users must export at most 5 reports per minute.",
      "reports.per.minute count lte 5",
    ],
    ["The exit code must be -1.", "exit.code exit_code eq -1"],
    ["The threshold must be -0.5.", "threshold value eq -0.5"],
    [
      "The OpenCode bootstrap command shall be kibi-bootstrap",
      'opencode.bootstrap.command bootstrap_command eq "kibi-bootstrap"',
    ],
    [
      "The Jev model must default to jev-latest",
      'jev.model default_model eq "jev-latest"',
    ],
    [
      "A superseded firm decision shall be reported as decision-firm-superseded",
      'superseded.firm.decision reported_code eq "decision-firm-superseded"',
    ],
  ])("%s", (text, expected) => {
    const suggestion = detectStrictSuggestion({}, text);
    if (suggestion?.kind !== "strict_property") throw new Error("no claim");
    const advised = suggestion.claim;
    const value =
      advised.value_set ??
      advised.value_string ??
      advised.value_int ??
      advised.value_number;
    expect(
      `${advised.subject_key} ${advised.property_key} ${advised.operator} ${JSON.stringify(value)}`,
    ).toBe(expected);

    const claim = extracted(text);
    expect(
      `${claim.subjectKey} ${claim.propertyKey} ${claim.operator} ${JSON.stringify(claim.value)}`,
    ).toBe(expected);
    expect(claim.unit).toBe(advised.unit);
  });
});

describe("the modeler takes no typed claim it cannot trust", () => {
  test.each([
    "The payload size must be at least 20 Mb.",
    "The cache size must be at most 64 KB.",
    "The port must be 8000-9000.",
    "The status must be pass/fail.",
    "The behavior must be fail-closed.",
    "The result must be at least ones.",
    "The price must be at most 100p.",
    "日本語 must be 5 ms.",
    "No timeout shall be 0 ms.",
    "None of the queues must hold at most 5 jobs.",
    "Passwords must be at least 8 characters long.",
    "At least one admin must exist.",
    "Requests must take at most 5 seconds.",
    "The service must keep at most 7 days of logs.",
    "The client must retry up to 5 times.",
    "Hooks must add at most one snippet per file per session.",
    "The client must keep at most 3 retries before failing.",
    "If offline, the queue must hold at most 5 jobs.",
    "The queue must hold at most 5 jobs and must log them.",
    "The queue must not hold at most 5 jobs.",
    "The queue holds at most 5 jobs.",
    "The queue must run. It holds at most 5 jobs.",
  ])("%s", (text) => {
    expect(["polarity", "eq"]).toContain(extracted(text).operator);
    expect(["string", "boolean"]).toContain(typeof extracted(text).value);
    expect(extracted(text).propertyKey).not.toMatch(/count|^value/);
  });
});

describe("count claims the modeler takes and leaves", () => {
  test.each(
    [
      "time",
      "millisecond",
      "second",
      "minute",
      "hour",
      "day",
      "week",
      "month",
      "year",
    ]
      .flatMap((unit) => [unit, `${unit}s`])
      .concat("ms"),
  )("leaves a bound on %s", (unit) => {
    expect(
      extracted(`The service must keep at most 7 ${unit} of logs.`).propertyKey,
    ).not.toBe("count");
  });

  test.each([
    "Hooks must add at most one snippet per session.",
    "Hooks must add at most one snippet per user session",
    "Hooks must add at most one snippet per file per sessions.",
  ])("leaves a per-session bound: %s", (text) => {
    expect(extracted(text).propertyKey).not.toBe("count");
  });

  test("keeps a count whose resource only mentions a session", () => {
    expect(
      extracted("Users must keep at most 3 per session keys."),
    ).toMatchObject({ propertyKey: "count", value: 3 });
  });

  test("takes a cap, which names no counted resource", () => {
    expect(extracted("The queue must cap at 5.")).toMatchObject({
      propertyKey: "count",
      operator: "lte",
      value: 5,
    });
  });
});
