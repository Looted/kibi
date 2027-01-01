import { describe, expect, test } from "bun:test";
import { InputError, KbRejection } from "../../../src/cli-errors.js";
import {
  estimateNormativeSignalConfidence,
  extractRequirementClaim,
} from "../../../src/operations/modeling/requirement-modeler.js";
import { detectStrictSuggestion } from "../../../src/operations/semantic-advisor/strict-rules.js";
import { detectTypedStrictSuggestion } from "../../../src/operations/semantic-advisor/typed-claim-rules.js";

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
        subjectKey: "the.export.format",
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

  test("preserves existing retention and enabled heuristic keys while reusing strict-rules.ts for typed strict claims including units", () => {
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

    for (const [text, subjectKey] of [
      ["Each timeout must be at least 30.", "timeout"],
      ["Every timeout must be at least 30.", "timeout"],
      ["A timeout must be at least 30.", "timeout"],
      ["An interval must be at least 30.", "interval"],
      ["Timeout of a session must be at least 30.", "timeout.of.a.session"],
    ] as const) {
      expect(
        extractRequirementClaim({ text, source: "s.md" }).claim.subjectKey,
        text,
      ).toBe(subjectKey);
    }

    for (const [text, subjectKey] of [
      ["The mode must be one of `a` or `b`.", "the.mode"],
      ["The token must match `^[a-z]+$`.", "the.token"],
    ] as const) {
      expect(
        extractRequirementClaim({ text, source: "s.md" }).claim.subjectKey,
        text,
      ).toBe(subjectKey);
    }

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
      subjectKey: "logical rule",
      propertyKey: "hold at most 64 atoms",
      operator: "polarity",
      value: "require",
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
      propertyKey: "timeout",
      operator: "gte",
      value: 1,
      unit: "ms",
      confidence: 0.8,
    });
  });

  test("takes a set claim from a negated clause", () => {
    expect(
      extractRequirementClaim({
        text: "The web app must never import node:fs.",
        source: "s.md",
      }).claim,
    ).toMatchObject({ propertyKey: "imports", operator: "excludes" });
  });

  test("leaves the advisor's expiry claim unpromoted", () => {
    const result = extractRequirementClaim({
      text: "Sessions expire after 30 minutes.",
      source: "s.md",
    });
    expect(result.extractionMode).toBe("fallback");
    expect(result.claim.propertyKey).toBe("statement");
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

  test("keeps the polarity claim of a long expiry sentence", () => {
    for (const [text, subjectKey, propertyKey] of [
      [
        "Session lifetime must expire after 30 minutes of idle time.",
        "Session lifetime",
        "expire after 30 minutes of idle time",
      ],
      [
        "Sessions must automatically expire after 30 minutes of inactivity.",
        "Sessions",
        "automatically expire after 30 minutes of inactivity",
      ],
    ] as const) {
      expect(
        extractRequirementClaim({ text, source: "s.md" }).claim,
        text,
      ).toMatchObject({ subjectKey, propertyKey, operator: "polarity" });
    }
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

const advised = (text: string) => {
  const suggestion = detectStrictSuggestion({}, text);
  if (suggestion?.kind !== "strict_property") throw new Error("no claim");
  const claim = suggestion.claim;
  const value =
    claim.value_set ??
    claim.value_string ??
    claim.value_int ??
    claim.value_number;
  return {
    keys: `${claim.subject_key} ${claim.property_key} ${claim.operator} ${JSON.stringify(value)}`,
    unit: claim.unit,
  };
};

describe("a typed claim of the modeler is the advisor's claim", () => {
  test.each([
    ["The payload size must be at most 10 MB.", "payload.size size lte 10"],
    [
      "The payload size must be at most 10 megabytes.",
      "payload.size size lte 10",
    ],
    ["The queue must hold at most 10 MB.", "queue hold_size lte 10"],
    [
      "Every currency in GBP, ILS and ZAR must be ISO-4217.",
      'currency be_iso_4217 includes ["GBP","ILS","ZAR"]',
    ],
    [
      "Every order in draft, pending must have at most 5 items.",
      'order have_at_most_5_items includes ["draft","pending"]',
    ],
    [
      "Users must keep at most 3 active sessions.",
      "user.session active_count lte 3",
    ],
    ["The exit code must be -1.", "exit.code exit_code eq -1"],
    ["The threshold must be -0.5.", "threshold value eq -0.5"],
    [
      "The OpenCode bootstrap command shall be kibi.bootstrap",
      'opencode.bootstrap.command bootstrap_command eq "kibi.bootstrap"',
    ],
    [
      "The Jev model must default to jev-latest",
      'jev.model default_model eq "jev-latest"',
    ],
    [
      "A superseded firm decision shall be reported as decision-firm-superseded",
      'superseded.firm.decision reported_code eq "decision-firm-superseded"',
    ],
    ["The result limit cap shall be 5.", "result.limit.cap limit_cap eq 5"],
  ])("%s", (text, expected) => {
    const advisor = advised(text);
    expect(advisor.keys).toBe(expected);
    const claim = extracted(text);
    expect(
      `${claim.subjectKey} ${claim.propertyKey} ${claim.operator} ${JSON.stringify(claim.value)}`,
    ).toBe(expected);
    expect(claim.unit).toBe(advisor.unit);
  });

  test.each([
    ["Each workspace must have exactly one owner", "owner count eq 1"],
    ["A logical rule shall hold at most 64 atoms.", "atoms count lte 64"],
    ["The palette must have exactly 3 colors.", "colors count eq 3"],
    [
      "Users must export at most 5 reports per minute.",
      "reports.per.minute count lte 5",
    ],
    ["Users must keep at most 3 sessions.", "user.session count lte 3"],
    [
      "An edit snippet shall hold at most 1,200 characters.",
      "characters count lte 1200",
    ],
    ["The queue must cap at 5.", "the.queue.must count lte 5"],
    ["The queue must cap at retries 5.", "the.queue.must retries_cap lte 5"],
  ])("abstains from the advisor's generic count: %s", (text, expected) => {
    expect(advised(text).keys).toBe(expected);
    expect(["polarity", "eq"]).toContain(extracted(text).operator);
    expect(typeof extracted(text).value).toBe("string");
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
    "Users must not keep at most 3 active sessions.",
    "If offline, users must keep at most 3 active sessions.",
    "Users keep at most 3 active sessions.",
    "The queue must not hold at most 5 jobs.",
  ])("%s", (text) => {
    expect(["polarity", "eq"]).toContain(extracted(text).operator);
    expect(["string", "boolean"]).toContain(typeof extracted(text).value);
    expect(extracted(text).propertyKey).not.toMatch(/count|_cap$|^value/);
  });
});

/** Neither the advisor nor the modeler types a value from the sentence. */
const expectNoTypedClaim = (text: string) => {
  const suggestion = detectStrictSuggestion({}, text);
  expect(suggestion, text).toBeNull();
  const claim = extracted(text);
  expect(["polarity", "eq"], text).toContain(claim.operator);
  if (claim.operator === "eq") expect(claim.propertyKey).toBe("statement");
};

/**
 * No typed claim is added: the modeler keeps the polarity, retention, enabled
 * or review claim it had, whatever the advisor's older shapes read.
 */
const expectNoAddedClaim = (text: string) => {
  expect(detectTypedStrictSuggestion({}, text), text).toBeNull();
  const claim = extracted(text);
  expect(["polarity", "eq", "bool"], text).toContain(claim.operator);
  if (claim.operator === "eq")
    expect(claim.propertyKey, text).toMatch(/^(?:statement$|Retention )/);
};

describe("a hyphenated description states no value", () => {
  test.each([
    "The exit code must be non-zero.",
    "The command must be non-interactive.",
    "The command must be cross-platform.",
    "The identifier must be non-empty.",
    "The ID must be auto-generated.",
    "The ID must be server-assigned.",
    "The ID must be globally-unique.",
    "The code must be self-documenting.",
    "The command must be long-running.",
    "The code must be machine-generated.",
    "The version must be semver-valid.",
  ])("%s", expectNoTypedClaim);
});

describe("a unitless decimal ending in zero states no value", () => {
  test.each([
    "The Go toolchain must be 1.20.",
    "The Python interpreter must be 3.10.",
    "The schema version must be 2.0.",
    "The sampling factor must be 1,000.50",
    "The Go toolchain must default to 1.20.",
    "The Python interpreter must be `3.10`.",
    "The Python interpreter must be one of 3.9 or 3.10.",
    "The ratio must be 2.0.",
    "The ratio must default to 2.0.",
    "The ratio must default to 10.50.",
    "The Python version must be 3.11.",
  ])("%s", expectNoTypedClaim);

  test.each([
    ["The sampling factor must be 1.05.", 1.05],
    ["The retry delay must be 2.50 seconds.", 2.5],
    ["The failure rate must be 1.50%.", 1.5],
  ])("keeps %s", (text, value) => {
    expect(extracted(text).value).toBe(value);
  });
});

describe("a decimal that is not a trailing-zero value keeps its claim", () => {
  test.each([
    "The loader must default to v1.20.",
    "The loader must default to 1.05.",
    "The loader must default to 1.0.1.",
    "The API 2.0 mode must be `fast`.",
  ])("%s", (text) => {
    expect(advised(text).keys).not.toBe("");
  });

  test("reads a two-part code after reported as", () => {
    expect(advised("A lost lock shall be reported as lock-lost").keys).toBe(
      'lost.lock reported_code eq "lock-lost"',
    );
  });
});

describe("a bounded size or duration keeps its verb", () => {
  test.each([
    ["The cache must hold at most 100 MB.", "hold_size"],
    ["The cache must evict at least 500 MB.", "evict_size"],
    ["The cache must always hold at most 100 MB.", "hold_size"],
    ["The cache must always be exactly 100 MB.", "size"],
    ["The queue must wait no fewer than 5 seconds.", "wait_duration"],
    [
      "The cache must reliably always hold at most 100 MB.",
      "reliably_hold_size",
    ],
  ])("%s", (text, key) => {
    expect(advised(text).keys.split(" ")[1]).toBe(key);
  });
});

test("keeps the machine a waypoint sentence names", () => {
  expect(
    advised(
      "In the billing flow, every path from draft to paid must pass through approved.",
    ).keys,
  ).toStartWith("billing.flow required_waypoints includes");
});

describe("a conditional or scoped sentence states no typed claim", () => {
  test.each([
    "If the cache is cold, the API must return within 500 ms.",
    "When offline, the retry count must be at most 10.",
    "In debug mode the log level must be `trace`.",
    "In tests the request timeout must be at most 90 seconds.",
    "In tests, the request timeout must be at most 90 seconds.",
    "During startup the queue must hold at most 512 MB.",
    "During startup, the queue must hold at most 512 MB.",
    "For admins, the session must expire after 30 minutes.",
    "After login, the token must be at least 5.",
    "Before a release, the feature must be enabled.",
    "While idle, the worker must be disabled.",
    "Unless overridden, logs must be retained for 30 days.",
    "Note: In tests the mode must be `fast`.",
    "- In tests the mode must be `fast`.",
    "12. In tests the mode must be `fast`.",
    "  - In tests the mode must be `fast`.",
    "The timeout during startup must be at most 5.",
    "The timeout must be `5s` when offline.",
  ])("%s", expectNoAddedClaim);

  test.each([
    "The header must be `if-modified-since`.",
    "In-memory caches must be enabled.",
    "`Cache-Control` in responses must be `no-store`.",
    "Inbound requests must be enabled.",
  ])("keeps %s", (text) => {
    expect(advised(text).keys).not.toBe("");
  });
});

describe("a scope that opens the subject states no typed claim", () => {
  test.each([
    "On failure, the exit code must be 1.",
    "On success, the exit code must be 0.",
    "By default, the request timeout must be 30 seconds.",
    "With TLS enabled, the listen port must be 443.",
    "Without TLS, the listen port must be 80.",
    "Under load, the queue must hold at most 5 jobs.",
    "Per tenant, the cache must hold at most 100 MB.",
    "On Linux, the config path must be /etc/kibi/config.json.",
    "Otherwise, retries must be at most 3.",
    "Upon failure, the exit code must be 1.",
    "Behind a proxy, the listen port must be 8080.",
    "Typically the request timeout must be 30 seconds.",
    "Ideally retries must be at most 3.",
    "Only the admin token must be at least 64 characters.",
    "Most uploads must be at most 10 MB.",
    "An operation that may call an external search hints provider shall be kb_search.",
  ])("%s", expectNoAddedClaim);
});

describe("a hyphenated word that names no identifier states no value", () => {
  test.each([
    "The server must be IPv6-ready.",
    "The service must be SOC2-compliant.",
    "The API gateway must be HTTP2-capable.",
    "The payment service must be PCI-DSS-compliant.",
    "The payment service must be PSD2-ready.",
    "The checkout flow must be WCAG-AA-compliant.",
  ])("%s", expectNoTypedClaim);
});

describe("the number readings the changeset describes", () => {
  test.each([
    [
      "The Python interpreter must be 3.11.",
      "python.interpreter interpreter eq 3.11",
    ],
    ["The Node runtime must be 18.17.", "node.runtime runtime eq 18.17"],
    ["The cache must be at most 100 MB.", "cache value lte 100"],
  ])("%s", (text, keys) => {
    expect(advised(text).keys).toBe(keys);
  });
});

describe("the claims of 1309 are kept for scoped subjects", () => {
  test.each([
    ["Daily backups must be retained for 30 days.", "Retention Days", 30],
    ["Early access must be enabled.", "enabled", true],
    [
      "Logs for the billing service must be retained for 90 days.",
      "Retention Days",
      90,
    ],
    [
      "Requests to the API must return within 200 ms.",
      "return within 200 ms",
      "require",
    ],
  ])("%s", (text, propertyKey, value) => {
    expect(extracted(text)).toMatchObject({ propertyKey, value });
  });

  test("keeps the set claim of a scoped sentence", () => {
    expect(extracted("Every table except logs must have id.")).toMatchObject({
      propertyKey: "required_fields",
    });
  });

  test("keeps the pattern claim of a scoped sentence", () => {
    expect(
      extracted("Order ids in the archive must match `^a$`."),
    ).toMatchObject({
      operator: "matches",
      value: "^a$",
    });
  });

  test("promotes no number written with a leading zero", () => {
    expect(extracted("The timeout must be at least 007.").operator).toBe(
      "polarity",
    );
    expect(extracted("The config file mode must be `0600`.").value).toBe(
      "0600",
    );
    expect(extracted("The timeout must be at least 1007.").value).toBe(1007);
    expect(extracted("The timeout must be at least 100.").value).toBe(100);
  });
});

describe("a labelled sentence adds no typed claim", () => {
  test.each([
    "Production: the request timeout must be 60 seconds.",
    "R1: The request timeout must be 30 seconds.",
    "Security: the session lifetime must be at most 8 hours.",
    "Windows: the config path must be C:/kibi/config.json.",
    "Staging: the log level must default to debug-verbose.",
  ])("%s", expectNoAddedClaim);
});
