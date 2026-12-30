import { describe, expect, test } from "bun:test";
import type { SemanticSignalKind } from "@getkibi/plugin-sdk";
import {
  BuiltinSemanticClassifier,
  chooseLane,
  createBuiltinSemanticClassifier,
  detectSignals,
} from "../src/index";

const kinds = (...list: SemanticSignalKind[]) => list.map((kind) => ({ kind }));

describe("detectSignals", () => {
  test("reports every matching kind once, in pattern order, with its evidence", () => {
    expect(
      detectSignals(
        "If the job fails clearly, admins can retry within 5 minutes in safe mode.",
      ),
    ).toStrictEqual([
      {
        kind: "numeric_cardinality",
        evidence: "5 minutes",
        candidateLane: "strict_property",
        confidence: 0.92,
      },
      {
        kind: "numeric_threshold",
        evidence: "within 5",
        candidateLane: "strict_property",
        confidence: 0.86,
      },
      {
        kind: "conditional",
        evidence: "If",
        candidateLane: "predicate",
        confidence: 0.82,
      },
      {
        kind: "permission",
        evidence: "can",
        candidateLane: "predicate",
        confidence: 0.8,
      },
      {
        kind: "state_or_default",
        evidence: "mode",
        candidateLane: "predicate",
        confidence: 0.74,
      },
      {
        kind: "normative_modal",
        evidence: "fails clearly",
        candidateLane: "observation_review",
        confidence: 0.65,
      },
    ]);
  });

  test("reports nothing for prose without signals", () => {
    expect(detectSignals("A blue sky.")).toStrictEqual([]);
  });

  test("reports a repeated cue only once", () => {
    expect(
      detectSignals("Admins may export logs and may delete them.").map(
        (signal) => [signal.kind, signal.evidence],
      ),
    ).toStrictEqual([
      ["permission", "may"],
      ["normative_modal", "may"],
    ]);
  });

  test("does not fire numeric_cardinality on bare numbers, versions, status codes, hashes, or issue ids", () => {
    for (const prose of [
      "Each request uses one serializer for its output.",
      "Missing documents return 404.",
      "Upstream redirects produce a 3xx status code.",
      "The v1 endpoint remains documented.",
      "Schema version 2.0 replaced the header.",
      "Digests are computed with SHA-256.",
      "See #1099 for background context.",
      "See SCEN-ANNOTATION-TIMEKEY-001.",
    ]) {
      expect(
        detectSignals(prose).some((s) => s.kind === "numeric_cardinality"),
      ).toBe(false);
    }
  });

  test("fires numeric_cardinality with explicit comparator, unit, or count context", () => {
    for (const prose of [
      "Each user has at most 3 active sessions.",
      "Timeout must be <= 30 seconds.",
      "Payloads must not exceed 10 MB.",
      "Error rate must stay below 1%.",
      "Step controls adjust by 0.1s.",
      "The cache stores 500 entries.",
      "Users must keep 12 active sessions.",
    ]) {
      expect(
        detectSignals(prose).some((s) => s.kind === "numeric_cardinality"),
      ).toBe(true);
    }
  });

  test("recognizes modal-free normative cues while excluding questions", () => {
    for (const prose of [
      "Logs never contain raw API secrets.",
      "Responses always include a request identifier.",
      "Do not retry non-idempotent writes.",
      "The validator does not accept relative paths.",
    ]) {
      expect(
        detectSignals(prose).some((s) => s.kind === "normative_modal"),
      ).toBe(true);
    }
    for (const question of [
      "Does it always return a request identifier?",
      "Why does the cache never evict pinned keys?",
      "Do not users expect fast responses?",
      "Should logs include timestamps? ",
    ]) {
      expect(
        detectSignals(question).some((s) => s.kind === "normative_modal"),
      ).toBe(false);
    }

    // Question sentences are stripped before normative_modal matching without
    // losing subsequent declarative sentences or line-break word boundaries.
    expect(
      detectSignals(
        "Should logs include timestamps? Logs never drop events.",
      ).find((s) => s.kind === "normative_modal")?.evidence,
    ).toBe("never");
    expect(
      detectSignals("Responses\nalways include an id.").find(
        (s) => s.kind === "normative_modal",
      )?.evidence,
    ).toBe("always");
    // Question filtering applies only to normative_modal, not other lanes.
    expect(
      detectSignals("Can admins export logs?").map((s) => s.kind),
    ).toStrictEqual(["permission"]);
  });

  test("preserves bare modal numeric, range, word-count, and version-bound strict signals", () => {
    for (const statement of [
      "The built-in aligner reuse threshold shall be 0.4",
      "The KB manifest version shall be 1",
      "The maximum bound participant name length shall be 3 words",
      "The repeated mutation failure threshold shall be 3 failed upserts",
      "Each search hint score must lie between 0 and 1",
      "The default catalog shall hold 20 tools",
    ]) {
      expect(
        detectSignals(statement).map((s) => s.kind),
        statement,
      ).toContain("numeric_cardinality");
    }

    for (const statement of [
      "A request allows a maximum of 5 retries",
      "Kibi must reject a runtime older than version 9.0",
      "Derived symbol coordinates shall start at KB schema version 13",
      "Session lifetime must expire after 30 minutes of idle time.",
    ]) {
      expect(
        detectSignals(statement).map((s) => s.kind),
        statement,
      ).toContain("numeric_threshold");
    }
  });
});

describe("chooseLane", () => {
  test.each([
    [[], "none"],
    [["normative_modal"], "observation_review"],
    [["numeric_cardinality"], "strict_property"],
    [["numeric_threshold"], "strict_property"],
    [["conditional"], "predicate"],
    [["permission"], "predicate"],
    [["state_or_default"], "predicate"],
    [["normative_modal", "state_or_default"], "predicate"],
    [["state_or_default", "numeric_threshold"], "strict_property"],
    [
      ["normative_modal", "conditional", "numeric_cardinality"],
      "strict_property",
    ],
  ] as const)("%j -> %s", (list, lane) => {
    expect(chooseLane(kinds(...list))).toBe(lane);
  });
});

describe("BuiltinSemanticClassifier", () => {
  const classifier = createBuiltinSemanticClassifier();

  test("is the builtin classifier with its id", () => {
    expect(classifier).toBeInstanceOf(BuiltinSemanticClassifier);
    expect(classifier.id).toBe("kibi-plugin-builtin.classifier");
  });

  test("scores each lane by its strongest signal and lists the signal kinds", () => {
    expect(
      classifier.classify({
        propositions: [
          { claimKey: "none", statement: "A blue sky." },
          { claimKey: "modal", statement: "Writers should log out." },
          { claimKey: "permission", statement: "Admins may switch mode." },
          {
            claimKey: "conditional",
            statement: "If offline, admins may queue.",
          },
          {
            claimKey: "strict",
            statement: "Tokens expire 5 days after issue.",
          },
          {
            claimKey: "threshold",
            statement: "Retained for 30 days if needed.",
          },
        ],
      }),
    ).toStrictEqual({
      decisions: [
        { claimKey: "none", lane: "none", confidence: 0 },
        {
          claimKey: "modal",
          lane: "observation_review",
          confidence: 0.65,
          signals: ["normative_modal"],
        },
        {
          claimKey: "permission",
          lane: "predicate",
          confidence: 0.8,
          signals: ["permission", "state_or_default", "normative_modal"],
        },
        {
          claimKey: "conditional",
          lane: "predicate",
          confidence: 0.82,
          signals: ["conditional", "permission", "normative_modal"],
        },
        {
          claimKey: "strict",
          lane: "strict_property",
          confidence: 0.92,
          signals: ["numeric_cardinality", "numeric_threshold"],
        },
        {
          claimKey: "threshold",
          lane: "strict_property",
          confidence: 0.92,
          signals: ["numeric_cardinality", "numeric_threshold", "conditional"],
        },
      ],
    });
  });
});
