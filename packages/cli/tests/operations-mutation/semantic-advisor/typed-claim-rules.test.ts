import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import {
  DATA_SIZE_SYMBOLS,
  DATA_SIZE_WORDS,
  UNIT_MAP,
  detectTypedStrictSuggestion,
  isScopedOrConditional,
} from "../../../src/operations/semantic-advisor/typed-claim-rules.js";

const payload = {
  id: "REQ-typed",
  properties: { title: "Typed", text_ref: "x" },
};

const claimOf = (statement: string) => {
  const suggestion = detectTypedStrictSuggestion(payload, statement);
  return suggestion && "claim" in suggestion
    ? {
        confidence: suggestion.confidence,
        evidence: suggestion.evidence,
        rationale: suggestion.rationale,
        ...suggestion.claim,
      }
    : suggestion;
};

describe("detectTypedStrictSuggestion", () => {
  test.each([
    ["ms", "ms"],
    ["millisecond", "ms"],
    ["milliseconds", "ms"],
    ["s", "seconds"],
    ["sec", "seconds"],
    ["secs", "seconds"],
    ["second", "seconds"],
    ["seconds", "seconds"],
    ["min", "minutes"],
    ["mins", "minutes"],
    ["minute", "minutes"],
    ["minutes", "minutes"],
    ["hr", "hours"],
    ["hrs", "hours"],
    ["hour", "hours"],
    ["hours", "hours"],
    ["day", "days"],
    ["days", "days"],
    ["week", "weeks"],
    ["weeks", "weeks"],
    ["month", "months"],
    ["months", "months"],
    ["year", "years"],
    ["years", "years"],
    ["byte", "bytes"],
    ["BYTES", "bytes"],
    ["B", "B"],
    ["kB", "kB"],
    ["MB", "MB"],
    ["GB", "GB"],
    ["TB", "TB"],
    ["KiB", "KiB"],
    ["MiB", "MiB"],
    ["GiB", "GiB"],
    ["TiB", "TiB"],
    ["kilobyte", "kilobytes"],
    ["Megabytes", "megabytes"],
    ["gigabytes", "gigabytes"],
    ["terabytes", "terabytes"],
    ["kibibytes", "kibibytes"],
    ["mebibytes", "mebibytes"],
    ["gibibytes", "gibibytes"],
    ["tebibytes", "tebibytes"],
    ["char", "characters"],
    ["chars", "characters"],
    ["character", "characters"],
    ["characters", "characters"],
    ["word", "words"],
    ["words", "words"],
    ["px", "pixels"],
    ["pixel", "pixels"],
    ["pixels", "pixels"],
    ["%", "percent"],
    ["percent", "percent"],
  ] as const)("canonicalizes unit %s -> %s", (rawUnit, expectedUnit) => {
    expect(claimOf(`The limit must be at most 10 ${rawUnit}.`)).toMatchObject({
      operator: "lte",
      value_int: 10,
      unit: expectedUnit,
    });
  });

  test("extracts comparative numeric constraints with units, decimals, commas, case, and whitespace", () => {
    expect(
      claimOf("  The Jev timeout MUST  BE  AT  LEAST  1  millisecond.  "),
    ).toStrictEqual({
      confidence: 0.88,
      evidence: "AT LEAST 1 millisecond",
      rationale:
        "Comparative numeric prose with units is a typed strict property constraint.",
      subject_key: "jev.timeout",
      property_key: "timeout",
      operator: "gte",
      value_type: "int",
      value_int: 1,
      unit: "ms",
    });

    expect(
      claimOf(
        "Seek proxy keyframe gap must be less than or equal to 1.5 seconds.",
      ),
    ).toStrictEqual({
      confidence: 0.88,
      evidence: "less than or equal to 1.5 seconds",
      rationale:
        "Comparative numeric prose with units is a typed strict property constraint.",
      subject_key: "seek.proxy.keyframe.gap",
      property_key: "gap",
      operator: "lte",
      value_type: "number",
      value_number: 1.5,
      unit: "seconds",
    });

    expect(
      claimOf("A performance trace shall be at most 524,288 bytes"),
    ).toStrictEqual({
      confidence: 0.88,
      evidence: "at most 524,288 bytes",
      rationale:
        "Comparative numeric prose with units is a typed strict property constraint.",
      subject_key: "performance.trace",
      property_key: "trace",
      operator: "lte",
      value_type: "int",
      value_int: 524288,
      unit: "bytes",
    });

    expect(claimOf("Resolution must be up to 1080px.")).toStrictEqual({
      confidence: 0.88,
      evidence: "up to 1080 px",
      rationale:
        "Comparative numeric prose with units is a typed strict property constraint.",
      subject_key: "resolution",
      property_key: "value_px",
      operator: "lte",
      value_type: "int",
      value_int: 1080,
      unit: "pixels",
    });

    expect(claimOf("Failure rate must be below 5%.")).toMatchObject({
      operator: "lt",
      value_int: 5,
      unit: "percent",
      property_key: "rate_percent",
    });
    expect(claimOf("Disk usage must be above 60 percent.")).toMatchObject({
      operator: "gt",
      value_int: 60,
      unit: "percent",
    });
    expect(
      claimOf("Retention must be greater than or equal to two days."),
    ).toMatchObject({
      operator: "gte",
      value_int: 2,
      unit: "days",
    });
    expect(claimOf("Timeout ms must be minimum 5 ms.")).toMatchObject({
      operator: "gte",
      property_key: "ms",
      value_int: 5,
      unit: "ms",
    });
    expect(claimOf("Payload must be maximum 10 MB.")).toMatchObject({
      operator: "lte",
      value_int: 10,
      property_key: "value",
      unit: "MB",
    });
    expect(claimOf("Latency must be no more than 200 ms.")).toMatchObject({
      operator: "lte",
      value_int: 200,
      unit: "ms",
    });
    expect(claimOf("Window must be no less than 3 hours.")).toMatchObject({
      operator: "gte",
      value_int: 3,
      unit: "hours",
    });
    expect(claimOf("History must be no fewer than 4 weeks.")).toMatchObject({
      operator: "gte",
      value_int: 4,
      unit: "weeks",
    });
    expect(claimOf("Delay must be less than 2 minutes.")).toMatchObject({
      operator: "lt",
      value_int: 2,
      unit: "minutes",
    });
    expect(claimOf("Archive must be greater than 1 year.")).toMatchObject({
      operator: "gt",
      value_int: 1,
      unit: "years",
    });
    // A mid-sentence condition states no value; an abbreviation is not one.
    expect(
      detectTypedStrictSuggestion(
        payload,
        "The timeout where set must be at most 5 ms.",
      ),
    ).toBeNull();
    expect(claimOf("The delay e.g. must be 5 ms.")).toMatchObject({
      operator: "eq",
      value_int: 5,
      unit: "ms",
    });
  });

  test("extracts exact numeric values with optional comma formatting, decimals, case, and units", () => {
    expect(
      claimOf("The scoped kb_check output budget SHALL BE 24,000 characters."),
    ).toStrictEqual({
      confidence: 0.88,
      evidence: "be 24,000 characters",
      rationale:
        "An exact numeric requirement value is a typed strict property.",
      subject_key: "scoped.kb.check.output.budget",
      property_key: "output_budget_chars",
      operator: "eq",
      value_type: "int",
      value_int: 24000,
      unit: "characters",
    });

    expect(
      claimOf("The engine read time limit cap shall be 115000 milliseconds"),
    ).toStrictEqual({
      confidence: 0.88,
      evidence: "be 115000 milliseconds",
      rationale:
        "An exact numeric requirement value is a typed strict property.",
      subject_key: "engine.read.time.limit.cap",
      property_key: "limit_cap",
      operator: "eq",
      value_type: "int",
      value_int: 115000,
      unit: "ms",
    });

    expect(claimOf("The similarity threshold shall be 0.75")).toStrictEqual({
      confidence: 0.88,
      evidence: "be 0.75",
      rationale:
        "An exact numeric requirement value is a typed strict property.",
      subject_key: "similarity.threshold",
      property_key: "threshold",
      operator: "eq",
      value_type: "number",
      value_number: 0.75,
    });

    expect(claimOf("Version shall always be 24.")).toStrictEqual({
      confidence: 0.88,
      evidence: "be 24",
      rationale:
        "An exact numeric requirement value is a typed strict property.",
      subject_key: "version",
      property_key: "value",
      operator: "eq",
      value_type: "int",
      value_int: 24,
    });
  });

  test("extracts unquoted exact code identifiers, dotted versions, paths, and default values", () => {
    expect(
      claimOf("The OpenCode bootstrap command SHALL ALWAYS BE kibi.bootstrap."),
    ).toStrictEqual({
      confidence: 0.86,
      evidence: "ALWAYS BE kibi.bootstrap",
      rationale:
        "An exact identifier or path requirement value is a string strict property.",
      subject_key: "opencode.bootstrap.command",
      property_key: "bootstrap_command",
      operator: "eq",
      value_type: "string",
      value_string: "kibi.bootstrap",
    });

    expect(
      claimOf("The code certificate version shall be kibi.code-certificate.v1"),
    ).toMatchObject({
      subject_key: "code.certificate.version",
      property_key: "certificate_version",
      operator: "eq",
      value_string: "kibi.code-certificate.v1",
    });

    expect(
      claimOf(
        "The latest Kibi signoff JSON view file shall be .kb/briefs/signoff/latest.json",
      ),
    ).toMatchObject({
      subject_key: "latest.kibi.signoff.json.view.file",
      property_key: "view_file",
      operator: "eq",
      value_string: ".kb/briefs/signoff/latest.json",
    });

    expect(claimOf("The Jev model must default to jev-latest.")).toStrictEqual({
      confidence: 0.86,
      evidence: "default to jev-latest",
      rationale:
        "An exact identifier or path requirement value is a string strict property.",
      subject_key: "jev.model",
      property_key: "default_model",
      operator: "eq",
      value_type: "string",
      value_string: "jev-latest",
    });

    expect(claimOf("The cache default must default to mem_lru.")).toMatchObject(
      {
        property_key: "default",
        value_string: "mem_lru",
      },
    );

    expect(
      claimOf(
        "A superseded firm decision shall be reported as decision-firm-superseded",
      ),
    ).toMatchObject({
      subject_key: "superseded.firm.decision",
      property_key: "reported_code",
      operator: "eq",
      value_string: "decision-firm-superseded",
    });

    // A relative clause narrows the subject beyond its key.
    expect(
      detectTypedStrictSuggestion(
        payload,
        "The error code of a read that hits its limit shall be QUERY_LIMIT_EXCEEDED",
      ),
    ).toBeNull();

    expect(
      claimOf("Error code of a read shall be QUERY_LIMIT_EXCEEDED"),
    ).toMatchObject({
      subject_key: "error.code.of.a.read",
      property_key: "error_code",
      operator: "eq",
      value_string: "QUERY_LIMIT_EXCEEDED",
    });

    expect(
      claimOf("The maximum size of a payload shall be 10 MB."),
    ).toMatchObject({
      property_key: "size",
      operator: "eq",
      value_int: 10,
      unit: "MB",
    });

    expect(claimOf("The entry file must be index.ts.")).toMatchObject({
      subject_key: "entry.file",
      property_key: "entry_file",
      operator: "eq",
      value_string: "index.ts",
    });

    expect(claimOf("The config file must be .kibi.json.")).toMatchObject({
      subject_key: "config.file",
      property_key: "config_file",
      operator: "eq",
      value_string: ".kibi.json",
    });
  });

  test.each([
    ["The journal version shall be kibi.v1", "journal_version"],
    ["The progress file shall be progress.json", "progress_file"],
    [
      "The signoff environment variable shall be KIBI_FMT",
      "environment_variable",
    ],
    ["The plugin id shall be kibi.opencode", "plugin_id"],
    ["The error code shall be QUERY_LIMIT", "error_code"],
    ["The summary fence shall be kibi.signoff", "summary_fence"],
    ["The bootstrap command shall be kibi_bootstrap", "bootstrap_command"],
    ["The check rule shall be proof_claims", "check_rule"],
    ["The setup step shall be proof_configure", "setup_step"],
    ["The report folder shall be kibi_report", "report_folder"],
    ["The brief directory shall be .kb/briefs", "brief_directory"],
    [
      "The description limit shall be 120 characters",
      "description_limit_chars",
    ],
    ["The time cap shall be 100 ms", "time_cap"],
    ["The output budget shall be 24000 characters", "output_budget_chars"],
    ["The receipt age shall be 60 seconds", "receipt_age"],
  ] as const)(
    "qualifies generic head noun in %s -> %s",
    (statement, expectedPropertyKey) => {
      expect(claimOf(statement)).toMatchObject({
        property_key: expectedPropertyKey,
      });
    },
  );

  test("extracts modal-bounded cardinality with lte, gte, eq, tabs, multiple spaces, and non-terminal session nouns", () => {
    expect(
      claimOf(
        "An\tOpenCode  Kibi guidance block SHALL hold at most 5 bullets.",
      ),
    ).toStrictEqual({
      confidence: 0.9,
      evidence: "at most 5 bullets",
      rationale:
        "Modal-bounded cardinality is a typed strict numeric property.",
      subject_key: "opencode.kibi.guidance.block",
      property_key: "max_bullets",
      operator: "lte",
      value_type: "int",
      value_int: 5,
    });

    expect(
      claimOf("Kibi shall read coverage rows in pages of at most 10 rows"),
    ).toStrictEqual({
      confidence: 0.9,
      evidence: "at most 10 rows",
      rationale:
        "Modal-bounded cardinality is a typed strict numeric property.",
      subject_key: "kibi",
      property_key: "max_rows",
      operator: "lte",
      value_type: "int",
      value_int: 10,
    });

    expect(claimOf("A logical rule shall hold at most 64 atoms")).toMatchObject(
      {
        subject_key: "logical.rule",
        property_key: "max_atoms",
        operator: "lte",
        value_int: 64,
      },
    );

    expect(
      claimOf("The Kibi signoff chat view shall show at most 15 rows"),
    ).toMatchObject({
      subject_key: "kibi.signoff.chat.view",
      property_key: "max_rows",
      operator: "lte",
      value_int: 15,
    });

    expect(
      claimOf("An edit snippet shall hold at most 1,200 characters."),
    ).toStrictEqual({
      confidence: 0.9,
      evidence: "at most 1,200 characters",
      rationale:
        "Modal-bounded cardinality is a typed strict numeric property.",
      subject_key: "edit.snippet",
      property_key: "max_characters",
      operator: "lte",
      value_type: "int",
      value_int: 1200,
      unit: "characters",
    });

    expect(claimOf("Backups must keep at least 2 replicas.")).toMatchObject({
      subject_key: "backup",
      property_key: "min_replicas",
      operator: "gte",
      value_int: 2,
    });

    expect(
      claimOf("Backups must keep no fewer than two replicas."),
    ).toMatchObject({
      operator: "gte",
      value_int: 2,
    });

    expect(claimOf("An order must have exactly 1 owner.")).toMatchObject({
      subject_key: "order",
      property_key: "owner_count",
      operator: "eq",
      value_int: 1,
    });

    expect(claimOf("Uploads must allow no more than 5 files.")).toMatchObject({
      operator: "lte",
      property_key: "max_files",
      value_int: 5,
    });

    expect(claimOf("The queue must accept up to 10,000 jobs.")).toMatchObject({
      operator: "lte",
      property_key: "max_jobs",
      value_int: 10000,
    });

    expect(
      claimOf("The archive must hold at most 1,000,000 events."),
    ).toMatchObject({
      operator: "lte",
      property_key: "max_events",
      value_int: 1000000,
    });

    // Non-terminal "session" noun (e.g. "session tokens") stays typed; only trailing session(s) defer to strict-count-rules.
    expect(claimOf("Users must keep at most 3 session tokens.")).toMatchObject({
      subject_key: "user",
      property_key: "max_session_tokens",
      operator: "lte",
      value_int: 3,
    });

    // Leading determiners (each/every) are stripped from emitted subject keys.
    expect(
      claimOf(
        "Every modeled proposition must have exactly one valid logical grounding.",
      ),
    ).toMatchObject({
      subject_key: "modeled.proposition",
      property_key: "valid_logical_grounding_count",
      operator: "eq",
      value_int: 1,
    });

    expect(
      claimOf("Each workspace must keep at most 4 active branches."),
    ).toMatchObject({
      subject_key: "workspace",
      property_key: "max_active_branches",
      operator: "lte",
      value_int: 4,
    });

    expect(
      detectTypedStrictSuggestion(
        payload,
        "A logical rule shall hold at most 64 atoms.",
        false,
      ),
    ).toBeNull();
  });

  test.each([
    "non-empty",
    "re-run",
    "pre-check",
    "post-check",
    "self-signed",
    "multi-line",
    "read-only",
    "write-only",
    "built-in",
    "in-memory",
    "end-to-end",
    "real-time",
    "up-to-date",
    "case-sensitive",
    "case-insensitive",
    "soft-deleted",
    "hard-deleted",
    "READ-ONLY",
  ])("rejects hyphenated English prose token %s", (token) => {
    expect(
      detectTypedStrictSuggestion(payload, `The mode must be ${token}.`),
    ).toBeNull();
  });

  test("rejects conditional, negated, multi-sentence, bare-be, session, and multi-modal inputs", () => {
    for (const prose of [
      "When offline, the timeout must be 5 ms.",
      "If enabled, backups must keep at least 2 replicas.",
      "Unless overridden, version shall be 2.",
      "For each request, the timeout must be 5 ms.",
      "An edit snippet shall be shown whole when it is at most 1,200 characters.",
      "A retry shall hold at most 3 attempts if offline.",
      "The queue shall hold at most 5 jobs unless paused.",
      "The cache shall hold at most 10 entries whenever enabled.",
      "The queue must not hold at most 5 jobs.",
      "The queue must not have exactly 2 workers.",
      "A hook shall not offer at least 3 requirement candidates.",
      "Kibi must not offer at most 3 candidates.",
      "The queue must never hold at most 5 jobs.",
      "The queue must always not hold at most 5 jobs.",
      "The queue shall no longer hold at most 5 jobs.",
      "The queue shouldn't hold at most 5 jobs.",
      "The queue mustn't hold at most 5 jobs.",
      "The timeout must not be at most 5 ms.",
      "The mode must never be foo-bar.",
      "Must the timeout be 5 ms?",
      "A must hold. Timeout must be 5 ms.",
      "Logs must hold; timeout must be 5 ms.",
      "Note\nThe cart must hold at most 5 items.",
      "The cart total must be at least 2 trailing words",
      "A job must run and timeout must be at least 5 ms.",
      "A job must run and version shall be 2.",
      "A job must run and model must default to jev-latest.",
      "A job must run and queue shall hold at most 5 items.",
      "The API must return at most 5 items and errors.",
      "The queue must hold at most 5 active pending worker jobs.",
      "The command must be kibi-bootstrap with extra flags.",
      "The entry file must be !foo.bar.",
      "The entry file must be foo.!bar.",
      "Users must keep at most 3 active sessions.",
      "Users must keep exactly 1 session.",
      "Plain descriptive sentence with no modal.",
      "Missing documents return 404.",
    ]) {
      expect(detectTypedStrictSuggestion(payload, prose), prose).toBeNull();
    }
  });
});

describe("units emitted by typed claims", () => {
  const unitsPl = readFileSync(
    new URL("../../../../core/src/units.pl", import.meta.url),
    "utf8",
  );
  const known = (kind: "symbol" | "word") =>
    new Set(
      [
        ...unitsPl.matchAll(new RegExp(`^unit_${kind}\\('?([^',]+)'?,`, "gm")),
      ].map((match) => match[1] as string),
    );
  // No fixed conversion ratio: units.pl compares these only with themselves.
  const opaque = ["months", "years", "characters", "words", "pixels"];

  test("are each known to units.pl or deliberately opaque", () => {
    const recognised = new Set([...known("symbol"), ...known("word")]);
    const emitted = new Set([
      ...UNIT_MAP.values(),
      ...DATA_SIZE_SYMBOLS,
      ...DATA_SIZE_WORDS.values(),
    ]);
    expect([...emitted].filter((unit) => !recognised.has(unit)).sort()).toEqual(
      [...opaque].sort(),
    );
  });

  test("spell every data-size symbol and word as units.pl does", () => {
    const byteUnits = (kind: "symbol" | "word") =>
      [
        ...unitsPl.matchAll(
          new RegExp(`^unit_${kind}\\('?([^',]+)'?, byte,`, "gm"),
        ),
      ]
        .map((match) => match[1])
        .sort();
    expect([...DATA_SIZE_SYMBOLS].sort()).toEqual(byteUnits("symbol"));
    expect([...DATA_SIZE_WORDS.keys()].sort()).toEqual(byteUnits("word"));
  });
});

describe("sentences that yield no typed claim", () => {
  test.each([
    "The payload size must be at least 20 Mb.",
    "The cache size must be at most 64 KB.",
    "The cache size must be at most 64 kb.",
    "The cache size must be at most 64 mb.",
    "The cache size must be 64 gb.",
    "The cache size must be 64 b.",
    "The queue must hold at most 20 Mb.",
    "The queue must hold at most 64 KB of memory.",
    "The queue must hold at most 5 MB of logs.",
    "The grade must be 3B.",
    "The exit code must be -1x_y.",
    "The port must be 8000-9000.",
    "The span must be 8000..9000.",
    "The span must be 10ms-20ms.",
    "The status must be pass/fail.",
    "The behavior must be fail-closed.",
    "The storage must be append-only.",
    "The behavior must be branch-local.",
    "The behavior must be human-readable.",
    "The error code must be human-readable.",
    "The result must be at least ones.",
    "The items must be at most tens.",
    "The price must be at most 100p.",
    `The timeout must be ${"9".repeat(310)} ms.`,
    `The timeout must be at most ${"9".repeat(310)} ms.`,
    `The queue must hold at most ${"9".repeat(20)} workers.`,
    "No timeout shall be 0 ms.",
    "None of the timeouts shall be 0 ms.",
    "Neither timeout shall be 0 ms.",
    "Nothing shall be 5 ms.",
    "Nobody shall keep at most 3 keys.",
  ])("%s", (statement) => {
    expect(detectTypedStrictSuggestion(payload, statement)).toBeNull();
  });

  test.each([
    ["The exit code must be -1.", { value_type: "int", value_int: -1 }],
    [
      "The threshold must be -0.5.",
      { value_type: "number", value_number: -0.5 },
    ],
    ["The payload size must be at most 10 megabytes.", { unit: "megabytes" }],
    [
      "The url path must be src/api/utils_v2.",
      { value_string: "src/api/utils_v2" },
    ],
    [
      "The folder must be .kb/requirements.",
      { value_string: ".kb/requirements" },
    ],
    [
      "The schema must be docs/entity-schema.md.",
      { value_string: "docs/entity-schema.md" },
    ],
    [
      "The behavior must default to fail-closed.",
      { value_string: "fail-closed" },
    ],
  ] as const)("%s", (statement, expected) => {
    expect(claimOf(statement)).toMatchObject(expected);
  });
});

describe("exact values that name something", () => {
  test.each([
    "code",
    "id",
    "identifier",
    "slug",
    "command",
    "version",
    "tag",
    "step",
  ])("reads three parts or more for a %s with a two-word subject", (noun) => {
    expect(
      claimOf(`The release ${noun} must be source-path-dangling.`),
    ).toMatchObject({ value_string: "source-path-dangling" });
  });

  test.each(["code", "id", "identifier", "slug", "command", "version", "rule"])(
    "reads no two-part value of a %s",
    (noun) => {
      expect(
        detectTypedStrictSuggestion(
          payload,
          `The release ${noun} must be release-candidate.`,
        ),
      ).toBeNull();
    },
  );

  test.each([
    "The command must be source-path-dangling.",
    "The ID must be branch-store-not-compiled.",
  ])("reads no hyphenated value under the generic key: %s", (statement) => {
    expect(detectTypedStrictSuggestion(payload, statement)).toBeNull();
  });

  test.each([
    "The rule must be well-formed.",
    "The file must be newline-terminated.",
    "The page must be single-column.",
    "The name must be lower-case.",
    "The key must be 256-bit.",
    "The file must be UTF-8.",
    "The error code must be well-formed.",
    "The error code must be newline-terminated.",
    "The error code must be single-column.",
    "The error code must be lower-case.",
    "The error code must be 256-bit.",
    "The error code must be 8-byte.",
    "The error code must be base64-encoded.",
    "The error code must be UTF-8.",
    "The currency code must be ISO-4217.",
    "The status must be 3-way.",
    "The status must be 24-hour-format.",
  ])("reads no value from a description: %s", (statement) => {
    expect(detectTypedStrictSuggestion(payload, statement)).toBeNull();
  });

  test.each([
    "pkg.foo-bar",
    "foo-bar.json",
    "kibi-1.0",
    "v1:2-a",
    "docs/x/a-b",
    "v1_2-b",
    "v1-2",
    "2026-01-01",
    "gpt-4-turbo",
  ])("reads %s as written", (value) => {
    expect(claimOf(`The release id must be ${value}.`)).toMatchObject({
      value_string: value,
    });
  });

  test("reads an encoding name inside an identifier", () => {
    expect(claimOf("The error code must be bad-utf-8.")).toMatchObject({
      value_string: "bad-utf-8",
    });
  });

  test("reads an ending in the middle of a name as part of it", () => {
    expect(claimOf("The plugin id shall be kibi-only-tool.")).toMatchObject({
      value_string: "kibi-only-tool",
    });
  });

  test.each(["1.25-2", "1-2.25", "read/write/execute"])(
    "abstains on %s",
    (value) => {
      expect(
        detectTypedStrictSuggestion(payload, `The status must be ${value}.`),
      ).toBeNull();
    },
  );

  test("reads grouped decimals and the largest exact integer", () => {
    expect(claimOf("The limit must be 1,000.5.")).toMatchObject({
      value_number: 1000.5,
    });
    expect(claimOf("The limit must be 9007199254740991.")).toMatchObject({
      value_int: Number.MAX_SAFE_INTEGER,
    });
  });
});

describe("unit words in a property key", () => {
  test.each([
    ["ms", "value"],
    ["weeks", "value"],
    ["MiB", "value"],
    ["megabytes", "value"],
    ["characters", "value_chars"],
    ["words", "value_words"],
    ["px", "value_px"],
    ["months", "value_months"],
    ["years", "value_years"],
    ["percent", "value_percent"],
  ])("keeps only an unconverted unit: %s", (unit, property_key) => {
    expect(claimOf(`The limit must be at most 10 ${unit}.`)).toMatchObject({
      property_key,
    });
  });

  test.each([
    ["The queue must hold at most 10 MB.", "hold_size", "MB"],
    [
      "The queue must hold no fewer than 20 megabytes.",
      "hold_size",
      "megabytes",
    ],
    [
      "The queue must wait no fewer than 5 seconds.",
      "wait_duration",
      "seconds",
    ],
  ])("names the quantity, not the unit: %s", (statement, key, unit) => {
    expect(claimOf(statement)).toMatchObject({ property_key: key, unit });
  });
});

describe("a range and a dated or numbered name", () => {
  test.each(["2026-01-01", "v1-2", "1-2x_y"])("reads id %s", (value) => {
    expect(claimOf(`The release id must be ${value}.`)).toMatchObject({
      value_string: value,
    });
  });

  test.each(["8000-9000", "10ms-20ms", "5%-10%", "1.5-2.5"])(
    "abstains on the range %s",
    (value) => {
      expect(
        detectTypedStrictSuggestion(
          payload,
          `The release id must be ${value}.`,
        ),
      ).toBeNull();
    },
  );
});

test("does not repeat a unit the property already ends in", () => {
  expect(claimOf("The payload words must be at most 10 words.")).toMatchObject({
    property_key: "words",
  });
});

describe("a compound name after a rule, fence, folder, file, name or key", () => {
  test.each(["rule", "fence", "folder", "file", "name", "key"])(
    "reads three parts or more for a %s",
    (noun) => {
      expect(
        claimOf(`The release ${noun} shall be branch-store-not-found.`),
      ).toMatchObject({ value_string: "branch-store-not-found" });
      expect(
        claimOf(`The release ${noun} shall be source-path-dangling.`),
      ).toMatchObject({ value_string: "source-path-dangling" });
    },
  );

  test.each([
    "well-formed",
    "newline-terminated",
    "single-column",
    "lower-case",
    "evidence-floor",
    "very-well-formed",
    "human-and-machine-readable",
    "up-to-date",
    "end-to-end",
    "out-of-order",
    "case-by-case",
    "read-and-write",
    "one-or-more",
  ])("reads no description of a rule: %s", (value) => {
    expect(
      detectTypedStrictSuggestion(payload, `The rule must be ${value}.`),
    ).toBeNull();
  });
});

describe("isScopedOrConditional", () => {
  test.each([
    "On failure the code must be 1.",
    "Today the session expires after 5 days.",
    "Jobs that run expire after 5 days.",
    "Sessions in the mobile app expire after 30 days.",
    "A session in a sandbox expires after 5 days.",
    "Sessions in an app in the cloud expire after 5 days.",
    "Jobs in the queue must be 5.",
    "At startup the code must be 1.",
    "  -  On failure, the code must be 1.",
    "Note: Typically retries must be 3.",
    "Note: The service must never import lodash.",
    "Note\nThe cart must hold at most 5 items.",
    "Production: the request timeout must be 60 seconds.",
    "R1: The request timeout must be 30 seconds.",
    "Security: the session lifetime must be at most 8 hours.",
    "Windows: the config path must be C:/kibi/config.json.",
    "Staging: the log level must default to debug-verbose.",
    "- Rule: the exit code must be 1.",
    "Retries, per tenant, must be 3.",
    "Today the timeout must be 5.",
    "Today  an  upload must be 5.",
    "Today a timeout expires after 5 minutes.",
    "Jobs that run must be 5.",
    "A user whose plan lapsed must be 5.",
    "Some uploads must be 5.",
    "Assembly uploads must be 5.",
    "Retries, sometimes, shall be reported as too-many-retries",
    "Fields a, b of users must be 5.",
    "On startup retries must be 5.",
    "-On startup retries must be 5.",
    "  - On startup retries must be 5.",
    "12. On startup retries must be 5.",
    "12) On startup retries must be 5.",
    "The caps of every job in the batch must be 5.",
    "Today the name columns of users must be 5.",
    "The a, b columns a user sees must be nullable.",
    "Today offline the cap must be 5.",
    "  Most uploads must be 5.",
    "-Most uploads must be 5.",
    "12) Most uploads must be 5.",
    "- Note: most uploads must be 5.",
    "Every today the cap in a, b must be 5.",
    "The a, b columns of users in the end must be nullable.",
  ])("reads a scope in %s", (statement) => {
    expect(isScopedOrConditional(statement)).toBe(true);
  });

  test.each([
    "At most 10 search hints must be shown.",
    "At  least one input must be present.",
    "The must-have list must be 5.",
    "The maximum size of a payload shall be 10 MB.",
    "All the sessions must expire after 5 minutes.",
    "Both the caps must be 5.",
    "The `a, the` list must be 5.",
    "The limit must be 5, and the cap too.",
    "- The timeout must be 5.",
    "Sessions expire a day later.",
    "A session expires a day later.",
    "Queues cap at the limit.",
    "The queue caps at the limit.",
    "The a, b column of users must be nullable.",
    "a, b field of users must be nullable.",
    "The a,  b  columns  of  users must be nullable.",
    "  The timeout must be 5.",
    "12. The timeout must be 5.",
    "2)  The timeout must be 5.",
    "Every  currency  in  GBP, ILS  and  ZAR must be ISO-4217.",
    "The a, b, and c columns of users must be nullable.",
    "Every currency in GBP, ILS and ZAR must be ISO-4217.",
    "Every order in draft, pending, or `sent` must have at most 5 items.",
    "The deleted_at, archived_at and `purged_at` columns of users must be nullable.",
    "A link without a reason shall be reported as reason-missing",
    "The only-child flag must be enabled.",
    "Atomic writes must be enabled.",
  ])("reads none in %s", (statement) => {
    expect(isScopedOrConditional(statement)).toBe(false);
  });
});

describe("a hyphenated value without literal marks", () => {
  test.each([
    "The release id must be REQ-001.",
    "The image tags must be build-7.",
  ])("is read for a naming noun: %s", (statement) => {
    expect(detectTypedStrictSuggestion(payload, statement)).not.toBeNull();
  });

  test.each([
    "The server must be IPv6-ready.",
    "The release service must be PCI-DSS-compliant.",
    "The release id must be 3-way.",
    "The release id must be 24-hour.",
  ])("is not read otherwise: %s", (statement) => {
    expect(detectTypedStrictSuggestion(payload, statement)).toBeNull();
  });
});

test.each([
  ["The cache must always hold at most 10 MB.", "hold_size"],
  ["The cache must reliably always hold at most 10 MB.", "reliably_hold_size"],
  ["The cache must always be exactly 10 MB.", "size"],
])("keys a bounded size by its verb: %s", (statement, property_key) => {
  expect(claimOf(statement)).toMatchObject({ property_key });
});

describe("a quality under an identifier noun states no value", () => {
  test.each([
    "The host name must be RFC1123-compliant.",
    "The package name must be PEP508-compliant.",
    "The backup file must be AES-256-encrypted.",
    "The backup file must be SHA256-verified.",
    "The API key must be SHA256-hashed.",
    "The token key must be HS256-signed.",
    "The release version must be semver2-compliant.",
    "The host name must be IDNA2008-valid.",
    "The file name must be TLS1.2-capable.",
    "The release rule name shall be x86-based.",
    "The release rule name shall be sha256-key-file-signed.",
    "The release rule name shall be one-two-key-AES-encrypted.",
    "The release rule name shall be AES-key-encrypted.",
    "The release rule name shall be sha256-salted-hashed.",
    "The release rule name shall be salted-AES-encrypted.",
    "The release rule name shall be well-formed.",
    "The release rule name shall be end-to-end-encrypted.",
  ])("%s", (statement) => {
    expect(detectTypedStrictSuggestion(payload, statement)).toBeNull();
  });

  test.each([
    ["The rule name must be migration-sync-v2.", "migration-sync-v2"],
    ["The rule name must be kibi-only-v2.", "kibi-only-v2"],
    [
      "The uncompiled branch store rule shall be branch-store-not-compiled.",
      "branch-store-not-compiled",
    ],
    [
      "The unapproved agent requirement rule shall be agent-requirement-unapproved.",
      "agent-requirement-unapproved",
    ],
    [
      "The self-attested exception approval rule shall be exception-approval-self-attested.",
      "exception-approval-self-attested",
    ],
    ["The package name must default to kibi-opencode.", "kibi-opencode"],
    [
      "A stale run shall be reported as branch-store-not-compiled.",
      "branch-store-not-compiled",
    ],
    [
      "The view file must be docs/get-started/index.md.",
      "docs/get-started/index.md",
    ],
  ])("keeps %s", (statement, value_string) => {
    expect(claimOf(statement)).toMatchObject({ value_string });
  });
});

describe("two parts around a slash", () => {
  test.each([
    "amd64/arm64",
    "x86_64/arm64",
    "read-only/read-write",
    "TLS1.2/TLS1.3",
    "v1.2/v1.3",
    "kibi/upsert_v2",
    "docs.v2/build_2",
    "HTTP/2",
  ])("are a choice, not a value: %s", (value) => {
    for (const verb of ["be", "default to"])
      expect(
        detectTypedStrictSuggestion(
          payload,
          `The target must ${verb} ${value}.`,
        ),
      ).toBeNull();
  });

  test.each([
    "/etc/kibi",
    "./build/out_1",
    "../kibi_v2",
    "/opt",
    "node:fs/promises",
    "docs/entity-schema.md",
    "config/app_v2.yaml",
    "src/main_v2.c",
    "src/app_v2/",
    "src/api/utils_v2",
  ])("belong to a path: %s", (value) => {
    expect(claimOf(`The config path must be ${value}.`)).toMatchObject({
      value_string: value,
    });
  });
});

describe("an integer written with a leading zero", () => {
  test.each([
    "The config file mode must be 0600.",
    "The umask must be 022.",
    "The error code must be 0042.",
    "The default ZIP code must be 02134.",
    "The offset must be -007.",
    "The timeout must be at least 030 seconds.",
    "The queue must hold at most 007 jobs.",
  ])("states no number: %s", (statement) => {
    expect(detectTypedStrictSuggestion(payload, statement)).toBeNull();
  });

  test.each([
    ["The retry count must be 0.", 0],
    ["The sampling factor must be 0.5.", 0.5],
  ])("leaves a plain zero: %s", (statement, value) => {
    expect(claimOf(statement)).toMatchObject(
      Number.isInteger(value) ? { value_int: value } : { value_number: value },
    );
  });
});

describe("a preposition other than of narrows the subject", () => {
  test.each([
    "The timeout in production must be 60 seconds.",
    "The session timeout for admins must be 15 minutes.",
    "The upload limit on mobile must be 10 MB.",
    "The cache TTL on Linux must be 300 seconds.",
    "The connection pool size per tenant must be 20.",
    "The response time under peak load must be at most 500 ms.",
    "The maximum upload size for free accounts must be 100 MB.",
    "Uploads from guests must be at most 5 MB.",
    "The password length for admins must be at least 16 characters.",
    "The timeout in ms must be 30.",
    "The a or b property on users must be nullable.",
  ])("%s", (statement) => {
    expect(isScopedOrConditional(statement)).toBe(true);
    expect(detectTypedStrictSuggestion(payload, statement)).toBeNull();
  });

  test.each([
    "The size of the upload must be at most 10 MB.",
    "The sign-in timeout must be 30 seconds.",
    "The `timeout in ms` value must be 30.",
    "Every currency in GBP, ILS and ZAR must be ISO-4217.",
  ])("keeps %s", (statement) => {
    expect(isScopedOrConditional(statement)).toBe(false);
  });
});

describe("a value the typed patterns cannot state", () => {
  test.each([
    "Not every upload must be at most 10 MB.",
    "Not all retries shall be 3.",
    "The link must expire in no fewer than 5 minutes.",
    "The token expiry must be 30 minutes.",
    "The session expiration must be at most 30 minutes.",
    "The expired entry count must be 3.",
    "The link expires and the grace period must be 5 days.",
    "The job must run for no fewer than 10 minutes.",
    "The job must start within no fewer than 10 minutes.",
    "The job must start in no fewer than 10 minutes.",
    "The job must start after no fewer than 10 minutes.",
    "The max upload must be 1.000 MB.",
    "The max upload must be at most 1.500 MB.",
    "The max upload must be 1,000.000 MB.",
  ])("%s", (statement) => {
    expect(detectTypedStrictSuggestion(payload, statement)).toBeNull();
  });

  test.each([
    ["The max upload must be 1.5 MB.", { value_number: 1.5 }],
    ["The max upload must be at most 1.0005 MB.", { value_number: 1.0005 }],
    ["The sampling factor must be 1.125.", { value_number: 1.125 }],
    [
      "The session expiry shall be reported as session-expired.",
      { value_string: "session-expired" },
    ],
    ["The queue must wait no fewer than 5 seconds.", { value_int: 5 }],
    ["The job must wait in line no fewer than 5 seconds.", { value_int: 5 }],
    ["The job must check in no fewer than 5 files.", { value_int: 5 }],
  ])("still reads %s", (statement, claim) => {
    expect(claimOf(statement)).toMatchObject(claim);
  });
});

describe("a subject that ends in a qualifier names no property", () => {
  test.each([
    "The maximum file size allowed must be 25 MB.",
    "The minimum password length required must be 12 characters.",
    "The maximum size supported must be 4 GB.",
    "The max attachment size permitted must be 20 MB.",
    "The maximum payload accepted must be 1 MB.",
    "The response time expected must be at most 200 ms.",
    "The timeout configured must be 30 seconds.",
    "The timeout setting must be 30 seconds.",
    "Files stored locally must be at most 1 GB.",
    "The total response time including retries must be at most 5 seconds.",
    "The page weight including images must be at most 2 MB.",
    "The request size including headers must be at most 8 kB.",
    "The build time excluding tests must be at most 10 minutes.",
    "The bundle size excluding vendor code must be at most 250 kB.",
    "The latency vs baseline must be at most 5 ms.",
    "The latency vs. baseline must be at most 5 ms.",
    "The latency versus baseline must be at most 5 ms.",
    "The total time plus retries must be at most 5 seconds.",
    "The total time minus retries must be at most 5 seconds.",
    "The total time w/ retries must be at most 5 seconds.",
    "The timeout using TLS must be 30 seconds.",
    "The timeout assuming warm caches must be 30 seconds.",
    "The timeout given cold caches must be 30 seconds.",
    "The timeout regardless of load must be 30 seconds.",
    "The timeout irrespective of load must be 30 seconds.",
    "The timeout instead of default must be 30 seconds.",
    "The timeout on-prem must be 30 seconds.",
    "The timeout off-peak must be 30 seconds.",
    "The quota per-tenant must be 5.",
    "It must be at most 64 characters.",
    "This must be at most 64 characters.",
    "That must be 5.",
    "They must be at most 64 characters.",
    "These must be 5.",
    "Those must be 5.",
    "Both must be 5.",
    "Today timeouts must be 30 seconds.",
    "Also the timeout must be 30 seconds.",
    "Then the timeout must be 30 seconds.",
    "Even the timeout must be 30 seconds.",
    "Given defaults timeouts must be 30 seconds.",
    "Zero uploads must be 30.",
    "Now the timeout must be 30 seconds.",
    "(Optional) Timeouts must be 30 seconds.",
    "- [Draft] Timeout must be 30 seconds.",
    "TODO timeout must be 30 seconds.",
  ])("%s", (statement) => {
    expect(isScopedOrConditional(statement)).toBe(true);
    expect(detectTypedStrictSuggestion(payload, statement)).toBeNull();
  });

  test.each([
    "The per-test report version must be 2.",
    "The on-call rota size must be 5.",
    "The zero-downtime window must be 5 minutes.",
    "The nowrap width must be 80 characters.",
    "The edge timeout must be 30 seconds.",
    "The bedside alarm delay must be 30 seconds.",
    "Users are capped at 5 sessions.",
    "The usage of itemized plans must be 5.",
    "The re-using limit must be 5.",
    "The givens limit must be 5.",
    "The even split width must be 5.",
    "The on-prem server count must be 5.",
  ])("keeps %s", (statement) => {
    expect(isScopedOrConditional(statement)).toBe(false);
  });

  test("a sentence with no modal or verb has no closing word", () => {
    expect(isScopedOrConditional("Audit logs are retained")).toBe(false);
  });

  test("a list of fields is read from the start of the subject only", () => {
    expect(isScopedOrConditional("Nullable user a, b columns must be 1.")).toBe(
      true,
    );
  });

  test("a reported code may follow any ending", () => {
    expect(
      claimOf("A decision that was edited shall be reported as edit-found."),
    ).toMatchObject({ property_key: "reported_code" });
  });
});

describe("a decimal after default to", () => {
  test("is the number that be states", () => {
    expect(claimOf("The timeout must default to 1.5.")).toMatchObject({
      property_key: "default_value",
      value_type: "number",
      value_number: 1.5,
    });
    expect(claimOf("The ratio must default to 0.5.")).toMatchObject({
      value_number: 0.5,
    });
  });

  test.each([12.5, 1.25])("reads every digit of %s", (value) => {
    expect(claimOf(`The ratio must default to ${value}.`)).toMatchObject({
      value_number: value,
    });
  });

  test.each([
    ["The TLS version must default to 1.2.", "1.2"],
    ["The token expiry must default to 1.5.", "1.5"],
    ["The build number must default to 007.5.", "007.5"],
    ["The build number must default to 1.5.2.", "1.5.2"],
    ["The build name must default to v1.5.", "v1.5"],
    ["The build name must default to 1.5x.", "1.5x"],
    ["The mismatch shall be reported as 1.5.", "1.5"],
  ])("stays a string in %s", (statement, value) => {
    expect(claimOf(statement)).toMatchObject({
      value_type: "string",
      value_string: value,
    });
  });
});

describe("a dotted name", () => {
  test("is one word in a property key", () => {
    expect(claimOf("The Node.js version must be 20.")).toMatchObject({
      subject_key: "node.js.version",
      property_key: "nodejs_version",
    });
  });
});

describe("a value that describes a format states no literal", () => {
  test.each([
    "Database column names must be snake_case.",
    "Environment variable names must be UPPER_SNAKE_CASE.",
    "Constant names shall be UPPER_CASE.",
    "JSON field names must be lower_snake_case.",
    "Identifiers must be snake_case.",
    "The file name must be snake_case.",
    "The identifier name must be camelCase.",
    "The identifier name must be kebab-case.",
    "The identifier name must be PascalCase.",
    "Release tags must be vX.Y.Z.",
    "The release tag must be vMAJOR.MINOR.PATCH.",
    "Version numbers must be MAJOR.MINOR.PATCH.",
    "The start time must be HH:MM.",
    "Timestamps must be HH:MM:SS.",
    "The date must be DD.MM.YYYY.",
    "The timestamp must be YYYY-MM-DDTHH:MM.",
    "The timestamp must be ISO_8601.",
    "The file name must be YYYY-MM-DD.",
    "The file name must be YYYY-MM-DD.log.",
    "The encryption key must be AES-256.",
    "The signing key must be RSA-4096.",
    "The language tag must be BCP-47.",
    "The key must be FIPS-140-2.",
    "The language tag must be BCP47.",
    "The release tag must be X.Y.",
    "The release tag must be x.camelCase.",
    "The date must be yyyy.mm.dd.",
    "The release tag must be 1.X.",
    "The encoding name must be utf-8.",
    "The encoding name must be iso-8859.",
    "The release tag must default to vX.Y.Z.",
  ])("%s", (statement) => {
    expect(detectTypedStrictSuggestion(payload, statement)).toBeNull();
  });

  test.each(["format", "convention", "pattern", "style"])(
    "is kept under a %s",
    (noun) => {
      expect(claimOf(`The naming ${noun} must be snake_case.`)).toMatchObject({
        property_key: noun,
        value_string: "snake_case",
      });
    },
  );

  test.each([
    "v2.1.0",
    "02:00",
    "kibi.showcase",
    "app_case_id",
    "app.useCaseId",
    "app.caselaw",
    "X-Request.ID",
    "main.log",
    "x.main",
    "A-1:b",
    "ab12.cd",
    "my.AES-256",
    "dd.log.d1x",
  ])("still reads the literal %s", (value) => {
    expect(claimOf(`The release tag must be ${value}.`)).toMatchObject({
      value_string: value,
    });
  });
});

describe("a scope beside the subject", () => {
  test.each([
    "The session timeout (for admins) must be 15 minutes.",
    "The timeout (per request) must be at most 30 seconds.",
    "The max upload size (guests) must be 5 MB.",
    "The timeout (staging) must be 5 minutes.",
    "The retention (production only) must be 30 days.",
    "The cache size [per node] must be at most 2 GB.",
    "The cache size {node} must be at most 2 GB.",
    "The page size (default) must be 50.",
    "The timeout (in ms) must be 30000.",
    "The timeout - admin only - must be 15 minutes.",
    "The timeout – admin – must be 15 minutes.",
    "The timeout — admin — must be 15 minutes.",
    "The timeout / admin must be 15 minutes.",
    "Timeouts other than login must be 60 seconds.",
    "The response time excl. network must be at most 200 ms.",
    "The response time incl network must be at most 200 ms.",
    "Timeouts net of retries must be 5 seconds.",
    "The size inclusive of headers must be 5 MB.",
    "The size exclusive of headers must be 5 MB.",
    "Timeouts excepting login must be 5 seconds.",
    "Timeouts not counting login must be 5 seconds.",
    "Timeouts sans login must be 5 seconds.",
    "Timeouts post-login must be 5 seconds.",
    "Timeouts pre-login must be 5 seconds.",
    "Timeouts cross-region must be 5 seconds.",
    "Timeouts in-region must be 5 seconds.",
    "Timeouts intra-region must be 5 seconds.",
    "Timeouts mid-upload must be 5 seconds.",
    "However timeouts must be 30 seconds.",
    "Thus timeouts must be 30 seconds.",
    "Hence timeouts must be 30 seconds.",
    "Perhaps the timeout must be 30 seconds.",
    "Maybe the timeout must be 30 seconds.",
    "The upload size max must be 5 MB.",
    "The upload size min must be 5 MB.",
    "The upload size maximum must be 5 MB.",
    "The upload size minimum must be 5 MB.",
    "The latency end-to-end must be 5 ms.",
    "The timeout here must be 5 seconds.",
    "The timeout itself must be 5 seconds.",
    "The timeout too must be 5 seconds.",
    "The timeout alone must be 5 seconds.",
    "The timeout now must be 5 seconds.",
    "The timeout today must be 5 seconds.",
    "The timeout therefore must be 5 seconds.",
    "The timeout TBD must be 5 seconds.",
    "The upload limit hard must be 5 MB.",
    "The timeout soft must be 5 seconds.",
    "The response time worst case must be 5 ms.",
    "NFR-12 Timeout must be 30 seconds.",
    "REQ-7 Uploads must be at most 5 MB.",
  ])("%s", (statement) => {
    expect(detectTypedStrictSuggestion(payload, statement)).toBeNull();
  });

  test.each([
    "The climax must be 5.",
    "The admin timeout must be 30 seconds.",
    "The UTF-8 limit must be 5.",
    "The `size (bytes)` limit must be 5.",
    "The sign-in delay must be 5 seconds.",
    "The nowhere count must be 5.",
  ])("keeps %s", (statement) => {
    expect(isScopedOrConditional(statement)).toBe(false);
  });
});

describe("capitals followed by numbers", () => {
  test.each(
    "ISO IEC RFC AES SHA RSA BCP FIPS PEP HS ES PS TLS SSL UTF IEEE NIST OWASP PCI SOC X ECDSA ED UUID ULID GUID POSIX".split(
      " ",
    ),
  )("name a standard after %s", (prefix) => {
    for (const value of [`${prefix}-256`, `${prefix}_1`]) {
      expect(
        detectTypedStrictSuggestion(payload, `The key must be ${value}.`),
      ).toBeNull();
    }
  });

  test("abstain for an algorithm under a name", () => {
    expect(
      detectTypedStrictSuggestion(payload, "The hash name must be SHA-256."),
    ).toBeNull();
  });

  test.each([
    "REQ-001",
    "ADR-12",
    "TEST-7",
    "JIRA-4521",
    "AAES-256",
    "SHA-256-v2",
    "my-SHA-256",
  ])("are an id in %s", (value) => {
    expect(claimOf(`The ticket id must be ${value}.`)).toMatchObject({
      value_string: value,
    });
  });
});

describe("a pattern with a literal part, or a style named in words", () => {
  test.each([
    "The log file name must be app-YYYY-MM-DD.log.",
    "The daily log file must be app-YYYY-MM-DD.log.",
    "The backup file name must be backup-YYYYMMDD.tar.gz.",
    "The backup archive must be backup-YYYY-MM-DD.tar.gz.",
    "The export file name must be orders_YYYYMMDD.csv.",
    "The export file name must be orders_YYYYMM.csv.",
    "The export file name must be orders_YY.csv.",
    "The dump file must be db-YYYYMMDD-HHMM.sql.gz.",
    "The dump file must be db-HHMMSS.sql.",
    "The report file must be report-MM.csv.",
    "The report file must be report-DD.csv.",
    "The report file must be report-HH.csv.",
    "The report file must be report-SS.csv.",
    "The Elasticsearch index must be logs-YYYY.MM.DD.",
    "The partition name must be events_YYYY_MM.",
    "The timestamp must be YYYY-MM-DDTHH:MM:SSZ.",
    "The git tag must be release-X.Y.Z.",
    "The hotfix branch must be hotfix/X.Y.Z.",
    "The release branch must be release/X.Y.",
    "The image tag must be vX.Y.Z-alpine.",
    "The image tag must be X.Y.Z-SHA.",
    "The release tag must be v1.X.",
    "The artifact name must be kibi-X.Y.Z.tgz.",
    "The wheel name must be kibi-X.Y.Z-py3-none-any.whl.",
    "The rotated log file name must be app.log.N.",
    "Constants must be ALL_CAPS.",
    "Environment variables must be UPPER_SNAKE.",
    "Module names must be lower_snake.",
    "Property names must be lower_camel.",
    "Property names must be upper.Pascal.",
    "Class names must be upper-kebab.",
    "Config keys must be dot.case.",
    "Config keys must be dot.separated.",
    "The export file must be Windows-1252.",
    "The export file must be CP-1252.",
    "The export file name must be app-YYYY.log.",
    "The dump file must be db-HHMM.sql.",
    "The file name must be yyyy.mm.log.",
    "The start time must be dd:mm.",
    "The start time must be hh:mm.",
    "The start time must be ss:mm.",
    "The release tag must be mm.1.",
    "The release tag must be X_Y.",
    "The export file must be latin_1.",
    "The maintenance window must be 02:00-04:00.",
    "The maintenance window must be 2:00..4:00.",
    "The time format must be 02:00-04:00.",
  ])("%s", (statement) => {
    expect(detectTypedStrictSuggestion(payload, statement)).toBeNull();
  });

  test.each([
    "app1-YYYYx.log",
    "x.Next",
    "kibi.Y2",
    "snakes.v1",
    "a.capsule",
    "my.dot.case",
    "dot.cases",
    "my-windows-1252",
    "windows-1252.log",
    "v1.02:00-04:00",
    "02:00-04:00:x",
  ])("still reads the literal %s", (value) => {
    expect(claimOf(`The release code must be ${value}.`)).toMatchObject({
      value_string: value,
    });
  });

  test("keeps a pattern the subject calls a format", () => {
    expect(
      claimOf("The file name pattern must be app-YYYY-MM-DD.log."),
    ).toMatchObject({ value_string: "app-YYYY-MM-DD.log" });
  });
});

describe("a placeholder in either case, and a version wildcard", () => {
  test.each([
    "The log file name must be app-yyyy-mm-dd.log.",
    "The log file name must be app-yyyy-MM-dd.log.",
    "The log file name must be app-yyyymmdd.log.",
    "The log file must be app-yyyy-mm-dd.log.",
    "The backup file name must be backup-yyyymmdd.tar.gz.",
    "The export file name must be orders_yyyy_mm_dd.csv.",
    "The index name must be logs-yyyy.mm.dd.",
    "The archive name must be export-yyyy-mm.zip.",
    "The archive name must be export-yyyy.zip.",
    "The archive name must be export-yyyymm.zip.",
    "The archive name must be export-yymmdd.zip.",
    "The dump file must be db-hhmm.sql.",
    "The dump file must be db-hhmmss.sql.",
    "The report file must be report-mm-dd.csv.",
    "The report file must be report-yy.mm.csv.",
    "The report file must be report-hh_ss.csv.",
    "The rotated log file name must be app.log.n.",
    "The git tag must be release-x.y.z.",
    "The image tag must be vx.y.z-alpine.",
    "The release branch must be release/x.y.",
    "The Node.js version must be 20.x.",
    "The Node.js version must be 18.x.",
    "The Node.js runtime must be 20.x.",
    "The Python version must be 3.x.",
    "The Kubernetes version must be 1.29.x.",
    "The library version must be 4.x.x.",
    "The release tag must be v2.x.",
    "The release tag must be 18.x.",
    "The release branch must be release/2.x.",
    "The release branch must be release-2.x.",
    "The maintenance branch must be 1.x.",
    "The Node.js version must default to 20.x.",
    "The phone number must be E.164.",
    "Phone numbers must be E.164.",
    "The release file must be mm.log.",
    "The release tag must be yy.1.",
    "The release tag must be dd.1.",
    "The release tag must be hh.1.",
    "The release tag must be ss.1.",
    "The MAC address must be XX:XX:XX:XX:XX:XX.",
    "The MAC address must be xx:xx:xx.",
  ])("%s", (statement) => {
    expect(detectTypedStrictSuggestion(payload, statement)).toBeNull();
  });

  test.each([
    "comm-dd.v1",
    "comm.hh",
    "ssl.mmap",
    "mm-1.v1",
    "app.log.nn",
    "app-mM.log",
    "app-Mm.log",
    "x.y1",
    "E.164a",
    "xE.164",
    "core.xml",
    "ayyyy.log",
    "yyyya.log",
    "XX-1:a",
  ])("still reads the literal %s", (value) => {
    expect(claimOf(`The release tag must be ${value}.`)).toMatchObject({
      value_string: value,
    });
  });
});

describe("date runs and counters beside literal parts", () => {
  test.each([
    "The migration file name must be YYYYMMDDHHMMSS_create_users.rb.",
    "Migration files must be YYYYMMDDHHMMSS_description.sql.",
    "The migration file must be db/migrate/YYYYMMDDHHMMSS_name.rb.",
    "The migration file name must be yyyyMMddHHmmss_name.sql.",
    "The backup file must be backup-YYYYMMDDHHMMSS.sql.",
    "The backup file name must be backup-yyyyMMddHHmmss.sql.",
    "The backup object key must be backups/YYYYMMDDHHMMSS.dump.",
    "The log file must be kibi-YYYYMMDDHHMMSS.log.",
    "The archive name must be logs-YYYYMMDDTHHMMSSZ.tar.gz.",
    "The log file must be app-YYYYMMDDHH.log.",
    "The log file must be app-yyyyMMddHH.log.",
    "The log file must be app-yyMMddHHmm.log.",
    "The dump file must be dump-DDMMYYYY.sql.",
    "The dump file must be dump-ddmmyyyy.sql.",
    "The dump file must be dump-mmddyyyy.sql.",
    "The file name must be export-DDMMYY.csv.",
    "The file name must be export-MMDDYYYY.csv.",
    "The file name must be export-MMYYYY.csv.",
    "The file name must be export-YYYYDDD.csv.",
    "The file name must be export-YYYYQQ.csv.",
    "The report file must be report-YYYYWW.pdf.",
    "The report file must be report-hhdd.pdf.",
    "The ADR file name must be NNNN-title.md.",
    "The ADR file must be docs/adr/NNNN-title.md.",
    "The ADR file name must be ADR-NNNN.md.",
    "The ADR file name must be adr-nnnn.md.",
    "The RFC file must be RFC-XXXX.md.",
    "The requirement file must be REQ-NNN.md.",
    "The spec file must be SPEC-NNN.md.",
    "The changeset file must be .changeset/NNN-name.md.",
    "The release tag must be release-MAJOR.MINOR.PATCH.",
    "The release tag must be release-MAJOR.MINOR.",
    "The release branch must be release/MAJOR.MINOR.",
    "The release branch must be release/vMAJOR.",
    "The release notes file must be notes-vMAJOR.md.",
    "The Kafka topic must be orders.vN.",
    "The build id must be build-NN.1.",
    "The file name must be FOO-title.md.",
    "The release tag must be release-ABC.",
    "The config path must be conf/APP/settings.",
  ])("%s", (statement) => {
    expect(detectTypedStrictSuggestion(payload, statement)).toBeNull();
  });

  test.each([
    "REQ-001",
    "dd.kibi.dev",
    "mm_prod",
    "app-ddmm.log",
    "that.v1",
    "a.tt",
    "xyyyymm.log",
    "nn.v1",
    "xx.v1a",
    "xMAJOR.v1",
    "ABC.MD",
    "Ab-cd.md",
  ])("still reads the literal %s", (value) => {
    expect(claimOf(`The release tag must be ${value}.`)).toMatchObject({
      value_string: value,
    });
  });
});

describe("capitals with no digit under each noun that holds patterns", () => {
  test.each(["name", "file", "tag", "path"])("abstains for a %s", (noun) => {
    expect(
      detectTypedStrictSuggestion(
        payload,
        `The readme ${noun} must be ABC-title.md.`,
      ),
    ).toBeNull();
  });

  test("reads only a whole run of date tokens", () => {
    expect(claimOf("The release code must be app-yymmx.log.")).toMatchObject({
      value_string: "app-yymmx.log",
    });
  });

  test("takes a compound code only as the whole value", () => {
    expect(
      detectTypedStrictSuggestion(
        payload,
        "The release code must be aa-bb-cc.v-ready.",
      ),
    ).toBeNull();
  });
});

describe("a capitalised placeholder under any noun", () => {
  test.each([
    "The Docker image must be ghcr.io/kibi/cli:VERSION.",
    "The container image must be kibi:VERSION.",
    "The image must be registry.example.com/app:TAG.",
    "The object key must be logs/ENV/app.log.",
    "The S3 key must be backups/DATE/dump.sql.",
    "The log directory must be /var/log/APP_NAME.",
    "The config directory must be /etc/SERVICE.",
    "The topic must be events.ENV.orders.",
    "The hostname must be SERVICE.internal.",
    "The backup URL must be s3://BUCKET/backups.",
    "The prefix must be tenants/TENANT_ID/.",
    "The callback URL must be https://HOST/callback.",
    "The redirect URI must be http://localhost:PORT/callback.",
    "The webhook URL must be https://hooks.example.com/services/TOKEN.",
    "The endpoint must be /api/VERSION/users.",
    "The endpoint must be /api/v2/VERSION.",
    "The artifact must be kibi-OS-ARCH.tar.gz.",
    "The archive must be kibi-PLATFORM.zip.",
    "The role ARN must be arn:aws:iam::ACCOUNT_ID:role/kibi.",
    "The database must be app_ENV.",
    "The release tag must be release-major.minor.patch.",
    "The release tag must be release-Major.Minor.",
    "The release tag must be release-Minor.Patch.",
    "The Kafka topic must be orders.vX.",
    "The module path must be example.com/mod/vX.",
    "The sitemap path must be /sitemap-N.xml.",
    "The sitemap path must be /sitemap.N.xml.",
    "The release tag must be release-MAJOR-1.log.",
  ])("%s", (statement) => {
    expect(detectTypedStrictSuggestion(payload, statement)).toBeNull();
  });

  test.each([
    "en_US.UTF-8",
    "TLSv1.2",
    "Apache-2.0",
    "s3://kibi-logs/v2",
    "a1/AB/c",
    "a/ABCx1/c",
    "a/xABC1/c",
    "xmajor.minor",
    "major.minors.v1",
    "sitemap-N.xml.bak1",
    "sitemap-xN.xml",
    "A.B2",
  ])("still reads the literal %s", (value) => {
    expect(claimOf(`The release code must be ${value}.`)).toMatchObject({
      value_string: value,
    });
  });

  test("keeps capitals that a format names", () => {
    expect(
      claimOf("The image format must be ghcr.io/kibi/cli:VERSION."),
    ).toMatchObject({ value_string: "ghcr.io/kibi/cli:VERSION" });
  });
});

describe("a capital placeholder beside a digit", () => {
  test.each([
    "The archive must be kibi_VERSION_linux_amd64.tar.gz.",
    "The artifact must be kibi-linux-x64-VERSION.tar.gz.",
    "The release asset must be kibi-VERSION-x86_64-unknown-linux-gnu.tar.gz.",
    "The wheel must be kibi-VERSION-py3-none-any.whl.",
    "The package file must be kibi_VERSION_amd64.deb.",
    "The package file must be kibi-VERSION-1.x86_64.rpm.",
    "The artifact must be kibi-OS-ARCH-2.48.0.tar.gz.",
    "The image must be ghcr.io/kibi/cli:VERSION-amd64.",
    "The image tag must be VERSION-alpine3.19.",
    "The image must be node:20-ENV.",
    "The Docker image must be ghcr.io/kibi/cli:v2-ENV.",
    "The bucket must be s3://kibi-ENV-logs-eu-west-1.",
    "The queue name must be orders-ENV-v2.",
    "The database must be kibi_ENV_v2.",
    "The log file must be app-ENV-1.log.",
    "The file must be config-ENV-v1.yaml.",
    "The S3 key must be backups/v2/TENANT-dump.sql.",
    "The URL must be https://api-ENV-2.kibi.dev.",
    "The database must be db1_DB_ID.",
    "The server name must be kibi-MCP-server.",
  ])("%s", (statement) => {
    expect(detectTypedStrictSuggestion(payload, statement)).toBeNull();
  });

  test.each([
    "en_US.UTF-8",
    "kibi.SHA256",
    "kibi.AES_256",
    "TLSv1.3",
    "libSQL2.db",
    "api-EU.v1",
    "db1.A_B",
  ])("still reads the literal %s", (value) => {
    expect(claimOf(`The release code must be ${value}.`)).toMatchObject({
      value_string: value,
    });
  });
});

describe("capitals outside the standard names beside lower case", () => {
  test.each([
    "AES-256-GCM.v1",
    "ADDR1.log",
    "ADR-0012.md",
    "MAJORS1.v1",
    "ANNA1.v1",
    "ABC-1.md",
    "docs/adr/ADR-0012-use-kibi.md",
    "db/KIBI_HOME2/x",
    "x2/UNITS2.md",
    "ABC1x.v1",
  ])("states no literal for %s", (value) => {
    expect(claimOf(`The release code must be ${value}.`)).toBeNull();
  });
});

describe("capital groups without lower-case text, or inside a word", () => {
  test.each(["docs/XMLthing.md", "kibi-MCP-server", "REL-MAJOR-1"])(
    "states no literal for %s",
    (value) => {
      expect(claimOf(`The release code must be ${value}.`)).toBeNull();
    },
  );

  test.each(["MAJORS-1", "XXXL-1"])("still reads the literal %s", (value) => {
    expect(claimOf(`The release code must be ${value}.`)).toMatchObject({
      value_string: value,
    });
  });
});
