import { describe, expect, test } from "bun:test";
import { detectTypedStrictSuggestion } from "../../../src/operations/semantic-advisor/typed-claim-rules.js";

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
    ["bytes", "bytes"],
    ["kb", "kb"],
    ["kib", "kib"],
    ["mb", "mb"],
    ["mib", "mib"],
    ["gb", "gb"],
    ["gib", "gib"],
    ["char", "characters"],
    ["chars", "characters"],
    ["character", "characters"],
    ["characters", "characters"],
    ["word", "words"],
    ["words", "words"],
    ["px", "pixels"],
    ["pixel", "pixels"],
    ["pixels", "pixels"],
    ["p", "pixels"],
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
      property_key: "timeout_ms",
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
      property_key: "gap_seconds",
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
      property_key: "trace_bytes",
      operator: "lte",
      value_type: "int",
      value_int: 524288,
      unit: "bytes",
    });

    expect(claimOf("Resolution must be up to 1080p.")).toStrictEqual({
      confidence: 0.88,
      evidence: "up to 1080 p",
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
    expect(claimOf("Payload must be maximum 10 mb.")).toMatchObject({
      operator: "lte",
      value_int: 10,
      unit: "mb",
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
    // Non-leading conditional words and lowercase abbreviations remain valid single clauses.
    expect(
      claimOf("The timeout where set must be at most 5 ms."),
    ).toMatchObject({
      operator: "lte",
      value_int: 5,
      unit: "ms",
    });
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
      property_key: "limit_cap_ms",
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
      claimOf("The OpenCode bootstrap command SHALL ALWAYS BE kibi-bootstrap."),
    ).toStrictEqual({
      confidence: 0.86,
      evidence: "ALWAYS BE kibi-bootstrap",
      rationale:
        "An exact identifier or path requirement value is a string strict property.",
      subject_key: "opencode.bootstrap.command",
      property_key: "bootstrap_command",
      operator: "eq",
      value_type: "string",
      value_string: "kibi-bootstrap",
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

    expect(
      claimOf(
        "The error code of a read that hits its limit shall be QUERY_LIMIT_EXCEEDED",
      ),
    ).toMatchObject({
      subject_key: "error.code.of.a.read.that.hit.its.limit",
      property_key: "error_code",
      operator: "eq",
      value_string: "QUERY_LIMIT_EXCEEDED",
    });

    expect(
      claimOf("Error code of a read shall be QUERY_LIMIT_EXCEEDED"),
    ).toMatchObject({
      subject_key: "error.code.of.a.read",
      property_key: "error_code",
      operator: "eq",
      value_string: "QUERY_LIMIT_EXCEEDED",
    });

    expect(
      claimOf("The maximum size of a payload shall be 10 mb."),
    ).toMatchObject({
      property_key: "size_mb",
      operator: "eq",
      value_int: 10,
      unit: "mb",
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
    ["The plugin id shall be kibi-opencode", "plugin_id"],
    ["The error code shall be QUERY_LIMIT", "error_code"],
    ["The summary fence shall be kibi-signoff", "summary_fence"],
    ["The bootstrap command shall be kibi-bootstrap", "bootstrap_command"],
    ["The check rule shall be proof-claims", "check_rule"],
    ["The setup step shall be proof_configure", "setup_step"],
    ["The report folder shall be kibi-report", "report_folder"],
    ["The brief directory shall be .kb/briefs", "brief_directory"],
    [
      "The description limit shall be 120 characters",
      "description_limit_chars",
    ],
    ["The time cap shall be 100 ms", "time_cap_ms"],
    ["The output budget shall be 24000 characters", "output_budget_chars"],
    ["The receipt age shall be 60 seconds", "receipt_age_seconds"],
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
