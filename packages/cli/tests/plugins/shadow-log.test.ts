// executable_for TEST-kibi-shadow-answer-log
import { afterEach, beforeEach, describe, expect, spyOn, test } from "bun:test";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import type {
  OntologyPackV1,
  PluginProviderStamp,
  PropertyAlignmentV1,
  SemanticClassifierV1,
  VocabularyAlignmentV1,
} from "@getkibi/plugin-sdk";

import { composeOntologyMatches } from "../../src/plugins/compose-ontology-packs.js";
import { composePropertyRanking } from "../../src/plugins/compose-property-alignment.js";
import { composeSemanticClassification } from "../../src/plugins/compose-semantic-classifier.js";
import {
  composeClaimComparison,
  composeSubjectRanking,
} from "../../src/plugins/compose-vocabulary-alignment.js";
import type {
  CapabilityModeResolution,
  CapabilityProviderBinding,
} from "../../src/plugins/registry.js";
import {
  SHADOW_LOG_ENV,
  SHADOW_LOG_MAX_BYTES,
  SHADOW_LOG_PATH,
  type ShadowLog,
  createShadowLog,
} from "../../src/plugins/shadow-log.js";

let root: string;
let saved: string | undefined;

beforeEach(() => {
  root = mkdtempSync(path.join(os.tmpdir(), "kibi-shadow-"));
  mkdirSync(path.join(root, ".kb"));
  saved = process.env[SHADOW_LOG_ENV];
  process.env[SHADOW_LOG_ENV] = "1";
});

afterEach(() => {
  if (saved === undefined) delete process.env[SHADOW_LOG_ENV];
  else process.env[SHADOW_LOG_ENV] = saved;
  rmSync(root, { recursive: true, force: true });
});

const clock = () => new Date("2026-01-02T03:04:05.000Z");

function file(): string {
  return path.join(root, SHADOW_LOG_PATH);
}

function lines(): Array<Record<string, unknown>> {
  return readFileSync(file(), "utf8")
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line));
}

function log() {
  const created = createShadowLog({ workspaceRoot: root, clock }, "kb_test");
  if (!created) throw new Error("expected a log");
  return created;
}

const STAMP = {
  pluginId: "model",
  pluginVersion: "2.0.0",
  capability: "kibi.property-alignment.v1",
  mode: "shadow",
  external: true,
  network: false,
  metered: false,
  model: "m-1",
} as PluginProviderStamp;

const ANSWER = {
  itemId: "a",
  input: { text: "Sessions expire." },
  builtin: "new",
  shadow: "new",
  confidence: 0.5,
};

describe("shadow log file", () => {
  test("is not created while logging is off", () => {
    for (const value of [undefined, "0", "true"]) {
      if (value === undefined) delete process.env[SHADOW_LOG_ENV];
      else process.env[SHADOW_LOG_ENV] = value;
      expect(
        createShadowLog({ workspaceRoot: root }, "kb_test"),
      ).toBeUndefined();
    }
    process.env[SHADOW_LOG_ENV] = "1";
    expect(createShadowLog(undefined, "kb_test")).toBeUndefined();
  });

  test("writes one line per answer and keeps itself out of Git", () => {
    log()(STAMP, [ANSWER, { ...ANSWER, itemId: "b", shadow: "ttl" }]);
    log()(STAMP, [{ ...ANSWER, itemId: "c", builtin: null }]);
    log()(STAMP, []);
    expect(lines()).toEqual([
      {
        at: "2026-01-02T03:04:05.000Z",
        operation: "kb_test",
        capability: "kibi.property-alignment.v1",
        pluginId: "model",
        pluginVersion: "2.0.0",
        model: "m-1",
        ...ANSWER,
        agree: true,
      },
      expect.objectContaining({ itemId: "b", agree: false }),
      expect.objectContaining({ itemId: "c", agree: null }),
    ]);
    expect(
      readFileSync(path.join(path.dirname(file()), ".gitignore"), "utf8"),
    ).toBe("*\n");
  });

  test("uses the current time and omits an undisclosed model", () => {
    const { model: _model, ...stamp } = STAMP;
    createShadowLog({ workspaceRoot: root }, "kb_test")?.(stamp, [ANSWER]);
    const [line] = lines();
    expect(line).not.toHaveProperty("model");
    expect(Number.isNaN(Date.parse(String(line?.at)))).toBe(false);
  });

  test("cuts long text and rotates at the size limit", () => {
    log()(STAMP, [{ ...ANSWER, input: "x".repeat(5000) }]);
    expect(String(lines()[0]?.input)).toHaveLength(2000);
    writeFileSync(file(), "y".repeat(SHADOW_LOG_MAX_BYTES - 10));
    log()(STAMP, [ANSWER]);
    expect(statSync(`${file()}.1`).size).toBe(SHADOW_LOG_MAX_BYTES - 10);
    expect(lines()).toHaveLength(1);
  });

  test("drops a line that alone exceeds the limit", () => {
    const huge = Array.from({ length: 3000 }, () => "z".repeat(2000));
    log()(STAMP, [{ ...ANSWER, input: huge }, ANSWER]);
    expect(lines()).toHaveLength(1);
  });

  test("reports a failed write on stderr and never throws", () => {
    const stderr = spyOn(process.stderr, "write").mockImplementation(
      () => true,
    );
    try {
      // No knowledge base: none is created.
      rmSync(path.join(root, ".kb"), { recursive: true });
      log()(STAMP, [ANSWER]);
      expect(existsSync(path.join(root, ".kb"))).toBe(false);
      // A log that is not a regular file.
      mkdirSync(file(), { recursive: true });
      log()(STAMP, [ANSWER]);
      // A .gitignore that cannot be written.
      rmSync(path.dirname(file()), { recursive: true });
      mkdirSync(path.join(path.dirname(file()), ".gitignore", "x"), {
        recursive: true,
      });
      writeFileSync(path.join(root, ".kb", "blocker"), "");
      log()(STAMP, [ANSWER]);
      // A thrown value that is not an Error.
      createShadowLog(
        {
          workspaceRoot: root,
          clock: () => {
            throw "no clock";
          },
        },
        "kb_test",
      )?.(STAMP, [ANSWER]);
      expect(stderr.mock.calls.length).toBeGreaterThanOrEqual(3);
      expect(String(stderr.mock.calls.at(-1)?.[0])).toContain("no clock");
    } finally {
      stderr.mockRestore();
    }
  });

  test("never follows a link out of the workspace", () => {
    const outside = mkdtempSync(path.join(os.tmpdir(), "kibi-outside-"));
    const stderr = spyOn(process.stderr, "write").mockImplementation(
      () => true,
    );
    try {
      symlinkSync(outside, path.join(root, ".kb", "briefs"), "dir");
      log()(STAMP, [ANSWER]);
      expect(existsSync(path.join(outside, "shadow", "answers.jsonl"))).toBe(
        false,
      );
      expect(String(stderr.mock.calls[0]?.[0])).toContain("leads outside");
    } finally {
      stderr.mockRestore();
      rmSync(outside, { recursive: true, force: true });
    }
  });
});

function binding<T>(
  pluginId: string,
  capability: T,
): CapabilityProviderBinding<T> {
  return {
    pluginId,
    pluginVersion: "1",
    packageName: null,
    mode: "shadow",
    permissions: { network: false, metered: false, secrets: [] },
    external: pluginId !== "builtin",
    capability,
    stamp: { ...STAMP, pluginId },
  } as unknown as CapabilityProviderBinding<T>;
}

function resolution<T>(
  builtin: T,
  shadow: T,
  extra: Partial<Record<"replace", T>> = {},
): CapabilityModeResolution<T> {
  return {
    builtin: binding("builtin", builtin),
    replace: extra.replace ? binding("other", extra.replace) : null,
    augment: [],
    shadow: [binding("model", shadow)],
  };
}

function answers() {
  return lines().map(({ itemId, builtin, shadow, agree }) => ({
    itemId,
    builtin,
    shadow,
    agree,
  }));
}

describe("shadow answers of each capability", () => {
  const vocabulary = (
    choice: string,
    same: boolean,
  ): VocabularyAlignmentV1 => ({
    id: "v",
    rankSubjects: (input) => ({
      decisions: input.clauses.map((c) => ({
        claimKey: c.claimKey,
        choice,
        confidence: 0.7,
      })),
    }),
    compareClaims: (input) => ({
      judgments: input.pairs.map((p) => ({
        pairKey: p.pairKey,
        sameObligation: same,
        confidence: 0.6,
      })),
    }),
  });
  const clauses = [
    {
      claimKey: "c1",
      text: "Logins end.",
      proposedSubjectKey: "login",
      candidates: [{ subjectKey: "session", score: 1 }],
    },
  ];
  const options = () => ({
    operationName: "kb_model_requirement",
    shadowLog: log(),
  });

  test("subject ranking and claim comparison", async () => {
    const both = resolution(
      vocabulary("new_subject", false),
      vocabulary("session", true),
    );
    await composeSubjectRanking(both, { clauses }, options());
    await composeClaimComparison(
      both,
      {
        pairs: [
          {
            pairKey: "p1",
            sharedKey: "session",
            left: { claimText: "a" },
            right: { claimText: "b" },
          },
        ],
      },
      options(),
    );
    expect(answers()).toEqual([
      { itemId: "c1", builtin: "new_subject", shadow: "session", agree: false },
      { itemId: "p1", builtin: false, shadow: true, agree: false },
    ]);
    expect(lines()[0]?.input).toEqual(clauses[0]);
  });

  test("a failed built-in leaves its answer null", async () => {
    const broken = vocabulary("x", true);
    broken.rankSubjects = () => {
      throw new Error("down");
    };
    await composeSubjectRanking(
      resolution(broken, vocabulary("session", true)),
      { clauses },
      options(),
    );
    expect(answers()[0]).toMatchObject({ builtin: null, agree: null });
  });

  test("property alignment", async () => {
    const ranker = (choice: string): PropertyAlignmentV1 => ({
      id: "p",
      rankProperties: (input) => ({
        decisions: input.clauses.map((c) => ({
          claimKey: c.claimKey,
          choice,
          confidence: 0.4,
        })),
      }),
    });
    const input = {
      clauses: [
        {
          claimKey: "c1",
          text: "Entries live an hour.",
          subjectKey: "cache",
          proposedPropertyKey: "lifetime",
          candidates: [{ propertyKey: "ttl" }],
        },
      ],
    };
    await composePropertyRanking(
      resolution(ranker("new_property"), ranker("ttl")),
      input,
      options(),
    );
    const broken = ranker("ttl");
    broken.rankProperties = () => {
      throw new Error("down");
    };
    await composePropertyRanking(
      resolution(broken, ranker("ttl")),
      input,
      options(),
    );
    expect(answers()).toEqual([
      { itemId: "c1", builtin: "new_property", shadow: "ttl", agree: false },
      { itemId: "c1", builtin: null, shadow: "ttl", agree: null },
    ]);
  });

  test("semantic classification, with and without a built-in answer", async () => {
    const classifier = (lane: string): SemanticClassifierV1 =>
      ({
        id: "c",
        classify: (input: { propositions: { claimKey: string }[] }) => ({
          decisions: input.propositions.map((p) => ({
            claimKey: p.claimKey,
            lane,
            confidence: 0.9,
          })),
        }),
      }) as unknown as SemanticClassifierV1;
    const input = { propositions: [{ claimKey: "c1", statement: "Must." }] };
    const advise = () => ({
      operationName: "kb_semantic_advisor",
      shadowLog: log(),
    });
    await composeSemanticClassification(
      resolution(classifier("rule"), classifier("rule")),
      input,
      advise(),
    );
    await composeSemanticClassification(
      resolution(classifier("rule"), classifier("predicate"), {
        replace: classifier("rule"),
      }),
      input,
      advise(),
    );
    const broken = classifier("rule");
    broken.classify = () => {
      throw new Error("down");
    };
    await composeSemanticClassification(
      resolution(classifier("rule"), classifier("predicate"), {
        replace: broken,
      }),
      input,
      advise(),
    );
    expect(answers()).toEqual([
      { itemId: "c1", builtin: "rule", shadow: "rule", agree: true },
      { itemId: "c1", builtin: null, shadow: "predicate", agree: null },
      { itemId: "c1", builtin: "rule", shadow: "predicate", agree: false },
    ]);
  });

  test("ontology matching", () => {
    const pack = (
      id: string,
      match: OntologyPackV1["match"],
    ): OntologyPackV1 => ({
      id,
      schemas: () => [
        {
          schemaId: `${id}.s`,
          predicateName: "holds",
          argumentNames: ["subject"],
          argumentTypes: ["entity"],
        },
      ],
      match,
    });
    const hit =
      (id: string, confidence: number): OntologyPackV1["match"] =>
      () => [
        {
          schemaId: `${id}.s`,
          predicateName: "holds",
          arguments: ["x"],
          polarity: "assert",
          confidence,
          evidence: "seen",
        },
      ];
    const builtin = pack("builtin", hit("builtin", 0.5));
    const context = { claimKey: "c1", statement: "x holds" };
    composeOntologyMatches(
      resolution(builtin, pack("model", hit("model", 0.8))),
      context,
      log(),
    );
    composeOntologyMatches(
      resolution(
        builtin,
        pack("model", () => []),
      ),
      context,
      log(),
    );
    // A replace pack answered: the built-in never ran.
    composeOntologyMatches(
      resolution(
        builtin,
        pack("model", () => []),
        {
          replace: pack("other", hit("other", 0.5)),
        },
      ),
      context,
      log(),
    );
    // A failed shadow pack gave no answer.
    composeOntologyMatches(
      resolution(
        builtin,
        pack("model", () => {
          throw new Error("down");
        }),
      ),
      context,
      log(),
    );
    expect(lines().map((l) => [l.builtin, l.shadow, l.confidence])).toEqual([
      [["builtin.s:assert(x)"], ["model.s:assert(x)"], 0.8],
      [["builtin.s:assert(x)"], [], null],
      [null, [], null],
    ]);
  });
});

function spyLog() {
  const calls: Parameters<ShadowLog>[] = [];
  const shadowLog: ShadowLog = (...args) => {
    calls.push(args);
  };
  return { calls, shadowLog };
}

describe("what a shadow record holds", () => {
  const comparer = (answered: readonly string[]): VocabularyAlignmentV1 => ({
    id: "v",
    rankSubjects: (input) => ({
      decisions: input.clauses
        .filter((c) => answered.includes(c.claimKey))
        .map((c) => ({
          claimKey: c.claimKey,
          choice: "new_subject",
          confidence: 0.25,
        })),
    }),
    compareClaims: (input) => ({
      judgments: input.pairs
        .filter((p) => answered.includes(p.pairKey))
        .map((p) => ({
          pairKey: p.pairKey,
          sameObligation: true,
          confidence: 0.75,
        })),
    }),
  });
  const clause = (claimKey: string) => ({
    claimKey,
    text: claimKey,
    proposedSubjectKey: "s",
    candidates: [],
  });
  const pair = (pairKey: string) => ({
    pairKey,
    sharedKey: "s",
    left: { claimText: "a" },
    right: { claimText: "b" },
  });

  test("the item, both answers and the confidence; unanswered items are skipped", async () => {
    const { calls, shadowLog } = spyLog();
    const options = { operationName: "kb_model_requirement", shadowLog };
    const both = resolution(comparer(["a", "b"]), comparer(["b"]));
    await composeSubjectRanking(
      both,
      { clauses: [clause("a"), clause("b")] },
      options,
    );
    await composeClaimComparison(
      both,
      { pairs: [pair("a"), pair("b")] },
      options,
    );
    expect(calls.map(([stamp]) => stamp.pluginId)).toEqual(["model", "model"]);
    expect(calls.map(([, recorded]) => recorded)).toStrictEqual([
      [
        {
          itemId: "b",
          input: clause("b"),
          builtin: "new_subject",
          shadow: "new_subject",
          confidence: 0.25,
        },
      ],
      [
        {
          itemId: "b",
          input: pair("b"),
          builtin: true,
          shadow: true,
          confidence: 0.75,
        },
      ],
    ]);
  });

  test("each classification decision with its own proposition", async () => {
    const { calls, shadowLog } = spyLog();
    const classifier: SemanticClassifierV1 = {
      id: "c",
      classify: (input: { propositions: { claimKey: string }[] }) => ({
        decisions: input.propositions.map((p) => ({
          claimKey: p.claimKey,
          lane: "rule",
          confidence: 0.9,
        })),
      }),
    } as unknown as SemanticClassifierV1;
    const propositions = [
      { claimKey: "c1", statement: "One." },
      { claimKey: "c2", statement: "Two." },
    ];
    await composeSemanticClassification(
      resolution(classifier, classifier),
      { propositions },
      { operationName: "kb_semantic_advisor", shadowLog },
    );
    expect(calls[0]?.[1]).toStrictEqual(
      propositions.map((input) => ({
        itemId: input.claimKey,
        input,
        builtin: "rule",
        shadow: "rule",
        confidence: 0.9,
      })),
    );
  });

  test("ontology matches in a fixed order, with the strongest confidence", () => {
    const pack = (
      id: string,
      matches: ReadonlyArray<readonly [string[], string, number]>,
    ): OntologyPackV1 => ({
      id,
      schemas: () => [
        {
          schemaId: `${id}.s`,
          predicateName: "holds",
          argumentNames: ["subject", "object"],
          argumentTypes: ["entity", "entity"],
        },
      ],
      match: () =>
        matches.map(([args, polarity, confidence]) => ({
          schemaId: `${id}.s`,
          predicateName: "holds",
          arguments: args,
          polarity: polarity as "assert",
          confidence,
          evidence: "seen",
        })),
    });
    const { calls, shadowLog } = spyLog();
    const context = { claimKey: "c1", statement: "x holds" };
    const builtin = pack("builtin", [
      [["a", "b"], "deny", 0.5],
      [["z", "w"], "assert", 0.5],
    ]);
    const shadow = pack("model", [
      [["y", "y"], "assert", 0.4],
      [["x", "x"], "assert", 0.9],
      [["x", "x"], "assert", 0.9],
    ]);
    const both = resolution(builtin, shadow);
    const matched = composeOntologyMatches(
      {
        ...both,
        augment: [binding("extra", pack("extra", [[["e", "e"], "deny", 1]]))],
      },
      context,
      shadowLog,
    );
    expect(matched.shadow.map((c) => c.arguments[0])).toEqual(["y", "x"]);
    expect(calls).toStrictEqual([
      [
        both.shadow[0]?.stamp ?? STAMP,
        [
          {
            itemId: "c1",
            input: context,
            builtin: ["builtin.s:assert(z,w)", "builtin.s:deny(a,b)"],
            shadow: ["model.s:assert(x,x)", "model.s:assert(y,y)"],
            confidence: 0.9,
          },
        ],
      ],
    ]);

    // Two shadow packs with one match list it once, and each has its record.
    calls.length = 0;
    const twice = composeOntologyMatches(
      { ...both, shadow: [...both.shadow, ...both.shadow] },
      context,
      shadowLog,
    );
    expect(twice.shadow.map((c) => c.arguments[0])).toEqual(["y", "x"]);
    expect(calls).toHaveLength(2);

    // A built-in that matched nothing answered [], and so did the shadow pack.
    calls.length = 0;
    composeOntologyMatches(
      resolution(pack("builtin", []), pack("model", [])),
      context,
      shadowLog,
    );
    expect(calls[0]?.[1][0]).toMatchObject({
      builtin: [],
      shadow: [],
      confidence: null,
    });
    expect(calls[0]?.[1][0]?.confidence).toBeNull();

    // A replace pack failed, so the built-in answered after all.
    calls.length = 0;
    const broken = pack("other", []);
    broken.match = () => {
      throw new Error("down");
    };
    composeOntologyMatches(
      resolution(builtin, pack("model", []), { replace: broken }),
      context,
      shadowLog,
    );
    expect(calls[0]?.[1][0]?.builtin).toHaveLength(2);
  });
});
