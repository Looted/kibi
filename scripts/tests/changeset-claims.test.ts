import { describe, expect, test } from "bun:test";
import {
  CLAIM_DOMAINS,
  type Claim,
  checkChangesetClaims,
  classifySentence,
  contradictionProblems,
  extractClaims,
  findTest,
  linkProblems,
  pendingChangesetFiles,
  splitSentences,
  stanceOf,
  stripClaimLinks,
  stripNoise,
} from "../changeset-claims.ts";

const FRONT = '---\n"@getkibi/cli": patch\n---\n\n<!-- release: fix -->\n\n';

function kinds(sentence: string): string[] {
  return classifySentence(sentence).map((c) => c.kind);
}

describe("claim forms", () => {
  test("equivalence: same output, identical findings, byte-identical, unchanged", () => {
    for (const sentence of [
      "It prints the same output as 2026.12.1.",
      "The findings are identical to before.",
      "The output is byte-identical.",
      "Their behaviour is unchanged.",
      "There is no behaviour change.",
      "There is no output change for this case.",
    ]) {
      expect(kinds(sentence), sentence).toContain("equivalence");
    }
    expect(kinds("The same edit made again goes through.")).toEqual([]);
  });

  test("refusal: refuses, rejects, fails with CODE; failing alone is no claim", () => {
    expect(kinds("`kb_x` refuses a short why.")).toEqual(["refusal"]);
    expect(kinds("A short why is rejected.")).toEqual(["refusal"]);
    expect(kinds("It is a refusal, not a retry.")).toEqual(["refusal"]);
    expect(kinds("The call fails with `IMPACT_POLICY_MISSING`.")).toEqual([
      "refusal",
    ]);
    expect(kinds("Kibi exits with ERR_X_Y when it cannot start.")).toEqual([
      "refusal",
    ]);
    expect(kinds("The replay fails when the tree is dirty.")).toEqual([]);
    expect(kinds("It never fails the proof; see KIBI_PROOF_X.")).toEqual([]);
    expect(kinds("The check fails with `required_evidence`.")).toEqual([]);
    expect(kinds("Fails with `REQUIRED_EVIDENCE`.")).toEqual(["refusal"]);
  });

  test("universality: every host, all harnesses, each operation, any tool", () => {
    const cases: [string, string][] = [
      ["It works on every host.", "hosts"],
      ["It works on all harnesses.", "hosts"],
      ["Each supported platform gets it.", "hosts"],
      ["It holds for every operation.", "operations"],
      ["It holds for any tool.", "operations"],
      ["Every plugin ships it.", "packages"],
      ["Every package ships it.", "packages"],
    ];
    for (const [sentence, domain] of cases) {
      const found = classifySentence(sentence).find(
        (c) => c.kind === "universality",
      );
      expect(found?.domain, sentence).toBe(domain);
    }
    expect(kinds("It holds for every requirement.")).toEqual([]);
  });

  test("a universality noun outside every domain has no domain", () => {
    // Defensive: domainOf is total over the nouns the pattern accepts.
    expect(Object.keys(CLAIM_DOMAINS)).toEqual([
      "hosts",
      "operations",
      "packages",
    ]);
  });

  test("removal: no longer needs, requires, asks for; names the removed input", () => {
    const [removal] = classifySentence(
      "Setup no longer needs `.kibi/impact-policy.json`.",
    );
    expect(removal).toEqual({
      kind: "removal",
      removed: ".kibi/impact-policy.json",
    });
    expect(kinds("It no longer requires a title.")).toEqual(["removal"]);
    expect(kinds("It no longer asks for a title.")).toEqual(["removal"]);
    expect(kinds("It no longer asks a question.")).toEqual(["removal"]);
    expect(kinds("It no longer spawns git.")).toEqual([]);
  });

  test("one sentence can make several claims", () => {
    expect(
      kinds("Every host refuses it with `A_B`, output unchanged."),
    ).toEqual(["equivalence", "refusal", "universality"]);
  });
});

describe("sentences and links", () => {
  test("links after a sentence, after its full stop, and standing alone", () => {
    const sentences = splitSentences(
      `${FRONT}First one is refused. <!-- test: a.test.ts::one --> Second is e.g. \`x\` fine <!-- test: b.test.ts::two -->. Third.\n\n<!-- test: c.test.ts::three -->\n\nFourth.`,
    );
    expect(sentences.map((s) => s.text)).toEqual([
      "First one is refused.",
      "Second is e.g. `x` fine .",
      "Third.",
      "Fourth.",
    ]);
    expect(sentences[0].links).toEqual(["a.test.ts::one"]);
    expect(sentences[1].links).toEqual(["b.test.ts::two"]);
    expect(sentences[2].links).toEqual(["c.test.ts::three"]);
  });

  test("bold titles and quoted endings split cleanly into separate sentences", () => {
    const sentences = splitSentences(
      `${FRONT}**Bold title.** Next sentence. He said "stop." Another one.`,
    );
    expect(sentences.map((s) => s.text)).toEqual([
      "**Bold title.**",
      "Next sentence.",
      'He said "stop."',
      "Another one.",
    ]);
  });

  test("a link with no sentence before it is dropped", () => {
    expect(splitSentences("<!-- test: a.test.ts::one -->")).toEqual([]);
  });

  test("a leading link in the first sentence stays with it", () => {
    const sentences = splitSentences(
      "<!-- test: a.test.ts::one -->Opening line.",
    );
    expect(sentences).toEqual([
      { text: "Opening line.", links: ["a.test.ts::one"] },
    ]);
  });

  test("a link alone in a paragraph attaches to the sentence before it", () => {
    const sentences = splitSentences(
      "Is refused.\n\n<!-- test: a.test.ts::one -->",
    );
    expect(sentences).toEqual([
      { text: "Is refused.", links: ["a.test.ts::one"] },
    ]);
  });

  test("bullets split, fenced code and the release marker are ignored", () => {
    const sentences = splitSentences(
      `${FRONT}- one item\n- two item\n\n\`\`\`\nrefused here.\n\`\`\`\n\n1. third item`,
    );
    expect(sentences.map((s) => s.text)).toEqual([
      "- one item",
      "- two item",
      "1. third item",
    ]);
  });

  test("stripClaimLinks leaves the text", () => {
    expect(stripClaimLinks("A. <!-- test: a::b --> B.")).toBe("A. B.");
  });

  test("extractClaims separates good and malformed links", () => {
    const { claims } = extractClaims(
      "x.md",
      `${FRONT}It is refused. <!-- test: a.test.ts::one --> <!-- test: nonsense --> <!-- test: ::x --> <!-- test: a:: -->`,
    );
    expect(claims).toHaveLength(1);
    expect(claims[0].links).toEqual([{ path: "a.test.ts", name: "one" }]);
    expect(claims[0].badLinks).toEqual(["nonsense", "::x", "a::"]);
  });

  test("unclassified sentences are reported only when they hold a claim keyword", () => {
    const { claims, unclassified } = extractClaims(
      "x.md",
      `${FRONT}It no longer spawns git. It prints a table. Output is identical to before.`,
    );
    expect(claims.map((c) => c.kind)).toEqual(["equivalence"]);
    expect(unclassified).toEqual([
      {
        file: "x.md",
        sentence: "It no longer spawns git.",
        keyword: "no longer",
      },
    ]);
  });
});

describe("stances", () => {
  test("each stance and its absence", () => {
    expect(stanceOf("It is refused.")).toBe("refuse");
    expect(stanceOf("Kibi blocks it.")).toBe("refuse");
    expect(stanceOf("It is now accepted.")).toBe("accept");
    expect(stanceOf("Kibi now accepts it.")).toBe("accept");
    expect(stanceOf("It no longer refuses it.")).toBe("accept");
    expect(stanceOf("It stops rejecting it.")).toBe("accept");
    expect(stanceOf("It needs a title.")).toBe("require");
    expect(stanceOf("It no longer needs a title.")).toBe("unrequire");
    expect(stanceOf("A flag now passes.")).toBe("accept");
    // Carrying a code along is not accepting what another changeset refuses.
    expect(
      stanceOf("An error with its own code passes through."),
    ).toBeUndefined();
    expect(stanceOf("It prints a table.")).toBeUndefined();
  });
});

describe("contradictions", () => {
  const stances = (files: Record<string, string>) =>
    Object.entries(files).flatMap(
      ([file, text]) => extractClaims(file, `${FRONT}${text}`).stances,
    );

  test("the same code with opposite verbs, in two changesets", () => {
    const problems = contradictionProblems(
      stances({
        "a.md": "Kibi refuses it with `FOO_BAR`.",
        "b.md": "Kibi now accepts input that raised `FOO_BAR`.",
      }),
    );
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain("a.md");
    expect(problems[0]).toContain("b.md");
    expect(problems[0]).toContain("FOO_BAR");
  });

  test("a generic code shared by unrelated changesets is no contradiction", () => {
    const generic = contradictionProblems(
      stances({
        "a.md": "Kibi refuses a bad range with `VALIDATION_FAILED`.",
        "b.md":
          "A `--base` that names a tag now passes, where it used to stop at `VALIDATION_FAILED`.",
      }),
    );
    expect(generic).toEqual([]);
    // Beside a shared name the generic code still names the subject.
    expect(
      contradictionProblems(
        stances({
          "a.md": "`kb_x` refuses it with `VALIDATION_FAILED`.",
          "b.md": "`kb_x` now accepts input that raised `VALIDATION_FAILED`.",
        }),
      ),
    ).toHaveLength(1);
  });

  test("two shared names, opposite verbs, no condition", () => {
    const problems = contradictionProblems(
      stances({
        "a.md": "`kb_x` needs `title`.",
        "b.md": "`kb_x` no longer needs `title`.",
      }),
    );
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain("kb_x, title");
  });

  test("a conditional sentence, one shared name, one file or equal stances do not conflict", () => {
    expect(
      contradictionProblems(
        stances({
          "a.md": "`kb_x` refuses a `title` under 12 words.",
          "b.md": "`kb_x` accepts a `title` otherwise.",
        }),
      ),
    ).toEqual([]);
    expect(
      contradictionProblems(
        stances({
          "a.md": "`kb_x` refuses it.",
          "b.md": "`kb_x` accepts it.",
        }),
      ),
    ).toEqual([]);
    expect(
      contradictionProblems(
        stances({ "a.md": "`kb_x` refuses `y`. `kb_x` accepts `y`." }),
      ),
    ).toEqual([]);
    expect(
      contradictionProblems(
        stances({
          "a.md": "`kb_x` refuses `y`.",
          "b.md": "`kb_x` refuses `y`.",
        }),
      ),
    ).toEqual([]);
  });
});

const ROUTE_TEST = `import { test, expect } from "bun:test";
import { createConsumerWorkspace } from "./workspace.js";

const ws = createConsumerWorkspace("x");

describe("outer", () => {
  test("a missing policy is refused with IMPACT_POLICY_MISSING", () => {
    const run = ws.json(["x"], {});
    expect(run.error.code).toBe("IMPACT_POLICY_MISSING");
  });

  test("compares with the baseline of the last release", () => {
    expect(ws.json(["x"], {})).toEqual(golden);
  });

  test("sends the input without .kibi/impact-policy.json", () => {
    expect(ws.json(["x"], {}).status).toBe("success");
  });

  it(
    "multi-line title",
    () => {
      expect(1).toBe(1);
    },
  );

  test("no assertion", () => {
    ws.json(["x"], {});
  });

  test("node assert methods", () => {
    assert.match(JSON.stringify(ws.json(["x"], {})), /Upgrade/);
  });

  for (const host of HOST_CAPABILITIES) {
    test(\`registry host \${host.id} through the CLI\`, () => {
      expect(ws.json([host.id], {})).toBeDefined();
    });
  }

  for (const op of OPERATION_REGISTRY) {
    test(\`registry operation \${op.name} through the CLI\`, () => {
      expect(ws.json([op.name], {})).toBeDefined();
    });
  }

  for (const op of OPERATION_CATALOG) {
    test(\`covers \${op.name} through the CLI\`, () => {
      expect(ws.json([op.name], {}).status).toBeDefined();
    });
  }

  test("covers a hand list", () => {
    for (const op of ["a", "b"]) {
      expect(ws.json([op], {})).toBeDefined();
    }
  });

  test("escaped \\"quote\\" title", () => {
    expect(ws.json(["x"], {})).toBeDefined();
  });
});
`;

const COND_TEST = `import { test, expect } from "bun:test";

test.if(process.platform !== "none")("a conditional title", async () => {
  expect(1).toBe(1);
});

test.if(false)("a conditional title that never runs", async () => {
  expect(1).toBe(1);
});

test("a plain title next to a conditional one", async () => {
  expect(1).toBe(1);
});
`;

const INNER_TEST = `import { test, expect } from "bun:test";
test("inner", () => {
  expect(parse("x")).toBe(1);
});
`;

function repo(files: Record<string, string>) {
  return {
    read: (path: string) => files[path],
    list: (dir: string) =>
      Object.keys(files)
        .filter((f) => f.startsWith(`${dir}/`))
        .map((f) => f.slice(dir.length + 1)),
  };
}

function claim(partial: Partial<Claim>): Claim {
  return {
    file: "c.md",
    kind: "refusal",
    sentence: "It is refused.",
    codes: [],
    refs: [],
    links: [],
    badLinks: [],
    ...partial,
  };
}

const T = "pkg/tests/route.test.ts";
const link = (name: string, path = T) => ({ path, name });

describe("stripNoise", () => {
  test("removes comments and empties strings, keeping lines and code", () => {
    expect(stripNoise('a("x\\"y", 1); // c\nb(`t\nu`);')).toBe(
      'a("", 1); \nb(`\n`);',
    );
    expect(stripNoise("a(); /* one\ntwo */ b();")).toBe(
      `a();${" ".repeat(7)}\n${" ".repeat(7)}b();`,
    );
    // An unterminated block comment runs to the end; an unterminated string
    // ends at the line.
    expect(stripNoise("a(); /* open")).toBe(`a();${" ".repeat(8)}`);
    expect(stripNoise("a('oops\nb();")).toBe("a(''\nb();");
    expect(stripNoise("a('open")).toBe("a(''");
    expect(stripNoise("x / y")).toBe("x / y");
    expect(
      stripNoise("const re = /`([^`]+)`/g; expect(re.test('a')).toBe(true);"),
    ).toBe("const re = /(?:)/g; expect(re.test('')).toBe(true);");
    expect(stripNoise("const q = /'/; expect(q.test(\"'\")).toBe(true);")).toBe(
      'const q = /(?:)/; expect(q.test("")).toBe(true);',
    );
    // Division after ++ / -- is not a regex; escaped chars and unterminated regexes are handled.
    expect(stripNoise("const n = i++ / 2 + j-- / 2;")).toBe(
      "const n = i++ / 2 + j-- / 2;",
    );
    expect(stripNoise("const re = /a\\/b/g;")).toBe("const re = /(?:)/g;");
    expect(stripNoise("const re = /abc\\\nnext();")).toBe(
      "const re = /(?:)/\nnext();",
    );
    expect(stripNoise("const re = /unterminated 1")).toBe("const re = /(?:)/");
  });
});

describe("findTest", () => {
  test("finds a test by title, with its enclosing headers", () => {
    const found = findTest(
      ROUTE_TEST,
      "a missing policy is refused with IMPACT_POLICY_MISSING",
    );
    expect(found?.body).toContain("IMPACT_POLICY_MISSING");
    expect(found?.body).not.toContain("baseline");
    expect(found?.context).toContain('describe("outer"');
  });

  test("a title on the next line, a templated title and an escaped quote", () => {
    expect(findTest(ROUTE_TEST, "multi-line title")?.body).toContain(
      "expect(1)",
    );
    expect(
      findTest(ROUTE_TEST, "covers kb_check through the CLI")?.context,
    ).toContain("OPERATION_CATALOG");
    expect(findTest(ROUTE_TEST, 'escaped "quote" title')).toBeDefined();
  });

  test("a skipped or todo test, or one in a skipped block, is flagged", () => {
    const src = (head: string) => `${head}\n  expect(1).toBe(1);\n});\n`;
    for (const head of [
      'test.skip("t", () => {',
      'it.skip("t", () => {',
      'test.todo("t", () => {',
      'test.concurrent.skip("t", () => {',
    ]) {
      expect(findTest(src(head), "t")?.skipped).toBe(true);
    }
    expect(
      findTest(
        'describe.skip("outer", () => {\n  test("t", () => {\n    expect(1).toBe(1);\n  });\n});\n',
        "t",
      )?.skipped,
    ).toBe(true);
    expect(
      findTest(
        'xdescribe("outer", () => {\n  test("t", () => {\n    expect(1).toBe(1);\n  });\n});\n',
        "t",
      )?.skipped,
    ).toBe(true);
    expect(findTest(src('test("t", () => {'), "t")?.skipped).toBe(false);
  });

  test("a missing title, or a template that does not fit, is not found", () => {
    expect(findTest(ROUTE_TEST, "nope")).toBeUndefined();
    expect(findTest(ROUTE_TEST, "covers  through the CLI")).toBeUndefined();
  });

  test("extracts bodies with unindented multiline template literals, wrapped headers, and single-line tests", () => {
    const src = `import { test, expect } from "bun:test";
describe("suite", () => {
  test("yaml fixture", () => {
    const doc = \`
key: value
other: \${"nested"}
\`;
    expect(doc).toContain("key");
  });

  test("one liner", () => expect(1).toBe(1));
  test("after one liner", () => {
    expect(2).toBe(2);
  });

  test(
    "wrapped header",
    () => {
      expect(3).toBe(3);
    },
  );
});
`;
    const yaml = findTest(src, "yaml fixture");
    expect(yaml?.body).toContain('expect(doc).toContain("key")');
    expect(yaml?.body).not.toContain("one liner");

    const oneLiner = findTest(src, "one liner");
    expect(oneLiner?.body).toContain("expect(1).toBe(1)");
    expect(oneLiner?.body).not.toContain("after one liner");
    expect(oneLiner?.body).not.toContain("expect(2)");

    const wrapped = findTest(src, "wrapped header");
    expect(wrapped?.body).toContain("expect(3).toBe(3)");
  });

  test("handles escaped template backticks, block comments, ++/-- division, and callback-less todo tests", () => {
    const src = `import { test, expect } from "bun:test";
test("edge scanner", () => {
  /* comment with ) and IMPACT_POLICY_MISSING */
  const s = \`escaped \\\` backtick and \\\${notInterp}\`;
  let i = 4;
  const half = i++ / 2 + i-- / 2;
  expect(s.length + half).toBeGreaterThan(0);
});

test.todo("callback-less todo");
`;
    const edge = findTest(src, "edge scanner");
    expect(edge?.body).toContain("toBeGreaterThan(0)");
    expect(edge?.body).not.toContain("callback-less todo");

    const todo = findTest(src, "callback-less todo");
    expect(todo?.skipped).toBe(true);

    // Block comments are stripped when checking refusal codes while ++/-- division stays intact.
    const [problem] = linkProblems(
      [
        claim({
          codes: ["IMPACT_POLICY_MISSING"],
          links: [{ path: "t/edge.test.ts", name: "edge scanner" }],
        }),
      ],
      repo({ "t/edge.test.ts": src }),
    );
    expect(problem).toContain("never mention IMPACT_POLICY_MISSING");
  });
});

describe("linkProblems", () => {
  const files = {
    [T]: ROUTE_TEST,
    "pkg/tests/inner.test.ts": INNER_TEST,
    "pkg/tests/cond.test.ts": COND_TEST,
  };
  const run = (c: Claim) => linkProblems([c], repo(files));

  test("a claim with no link says how to add one", () => {
    const [problem] = run(claim({}));
    expect(problem).toContain(".changeset/c.md: refusal claim");
    expect(problem).toContain("<!-- test: path/to/file.test.ts::test name -->");
  });

  test("a link to a skipped test is no evidence", () => {
    const skipped = ROUTE_TEST.replace(
      'test("a missing policy is refused',
      'test.skip("a missing policy is refused',
    );
    expect(skipped).not.toBe(ROUTE_TEST);
    const [problem] = linkProblems(
      [
        claim({
          codes: [],
          links: [
            link("a missing policy is refused with IMPACT_POLICY_MISSING"),
          ],
        }),
      ],
      repo({ [T]: skipped }),
    );
    expect(problem).toContain("skipped or a todo");
  });

  test("a link to a test that is expected to fail is no evidence", () => {
    for (const header of [
      'test.failing("a missing policy is refused',
      'test.fails("a missing policy is refused',
      'it.failing.each([1])("a missing policy is refused',
    ]) {
      const inverted = ROUTE_TEST.replace(
        'test("a missing policy is refused',
        header,
      );
      const [problem] = linkProblems(
        [
          claim({
            codes: [],
            links: [
              link("a missing policy is refused with IMPACT_POLICY_MISSING"),
            ],
          }),
        ],
        repo({ [T]: inverted }),
      );
      expect(problem, header).toContain("expected to fail");
    }
    for (const options of ["{ expectFailure: true }", "{ todo: true }"]) {
      const withOptions = ROUTE_TEST.replace(
        'test("a missing policy is refused with IMPACT_POLICY_MISSING"',
        `test("a missing policy is refused with IMPACT_POLICY_MISSING", ${options}`,
      );
      expect(withOptions).not.toBe(ROUTE_TEST);
      const [problem] = linkProblems(
        [
          claim({
            codes: [],
            links: [
              link("a missing policy is refused with IMPACT_POLICY_MISSING"),
            ],
          }),
        ],
        repo({ [T]: withOptions }),
      );
      expect(problem, options).toContain("skipped or a todo");
    }
  });

  test("a run that reports an inverting modifier is refused", () => {
    const [problem] = linkProblems(
      [
        claim({
          codes: [],
          links: [
            link("a missing policy is refused with IMPACT_POLICY_MISSING"),
          ],
        }),
      ],
      repo({ [T]: ROUTE_TEST }),
      {
        run: () => ({
          passed: true,
          ran: true,
          inverted: true,
          routes: [{ route: "cli", name: "x" }],
        }),
      },
    );
    expect(problem).toContain("inverts or voids");
  });

  test("a long sentence is shortened in the message", () => {
    const [problem] = run(
      claim({ sentence: `It is refused ${"x".repeat(200)}.` }),
    );
    expect(problem).toContain("...");
  });

  test("a malformed link is named, and not also reported as missing", () => {
    const problems = run(claim({ badLinks: ["nonsense"] }));
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain("'nonsense' that is not 'path::test name'");
  });

  test("a link to a file that is not a test, does not exist, or lacks the title", () => {
    expect(run(claim({ links: [link("x", "src/a.ts")] }))[0]).toContain(
      "not a test file",
    );
    expect(run(claim({ links: [link("x", "pkg/gone.test.ts")] }))[0]).toContain(
      "does not exist",
    );
    expect(run(claim({ links: [link("nope")] }))[0]).toContain(
      "has no test titled 'nope'",
    );
    for (const unsafe of [
      "/etc/passwd.test.ts",
      "../outside.test.ts",
      "pkg/../../outside.test.ts",
      "C:\\outside.test.ts",
    ]) {
      expect(run(claim({ links: [link("x", unsafe)] }))[0], unsafe).toContain(
        "relative path inside the repository",
      );
    }
  });

  test("a test with no assertion", () => {
    expect(run(claim({ links: [link("no assertion")] }))[0]).toContain(
      "asserts nothing",
    );
  });

  test("a test.if(cond)(title) test is found, and one that never runs is not evidence", () => {
    const H = "pkg/tests/cond.test.ts";
    expect(run(claim({ links: [link("a conditional title", H)] }))).toEqual([]);
    expect(
      run(
        claim({ links: [link("a conditional title that never runs", H)] }),
      )[0],
    ).toContain("skipped or a todo");
    expect(
      run(
        claim({ links: [link("a plain title next to a conditional one", H)] }),
      ),
    ).toEqual([]);
  });

  describe("running the linked test", () => {
    const named = link(
      "a missing policy is refused with IMPACT_POLICY_MISSING",
    );
    const good = {
      ran: true,
      passed: true,
      routes: [{ route: "cli", name: "x" }],
    };
    const runWith = (
      result: object,
      extra: object = {},
      c = claim({ links: [named] }),
    ) =>
      linkProblems([c], repo(files), {
        run: () => result as never,
        ...extra,
      });

    test("a passing test that entered a route is evidence", () => {
      expect(runWith(good)).toEqual([]);
    });

    test("a title that matched several tests is refused as ambiguous", () => {
      expect(runWith({ ...good, matched: 2 })[0]).toContain("matched 2 tests");
      expect(runWith({ ...good, matched: 1 })).toEqual([]);
    });

    test("a test that ran but entered no route is refused", () => {
      expect(runWith({ ...good, routes: [] })[0]).toContain(
        "reached no public route",
      );
    });

    test("a failing test is refused, with the tail of its output", () => {
      const [problem] = runWith({ ...good, passed: false, output: "boom" });
      expect(problem).toContain("failed when the ledger ran it alone:\nboom");
      expect(runWith({ ...good, passed: false })[0]).toEndWith("alone");
    });

    test("a title that matched no test is refused", () => {
      expect(runWith({ ...good, ran: false })[0]).toContain("ran no test");
    });

    test("the static checks come first, and runFor limits which links run", () => {
      let calls = 0;
      const counting = () => {
        calls++;
        return good as never;
      };
      linkProblems([claim({ links: [link("no assertion")] })], repo(files), {
        run: counting,
      });
      expect(calls).toBe(0);
      linkProblems([claim({ links: [named] })], repo(files), {
        run: counting,
        runFor: (file) => file !== "c.md",
      });
      expect(calls).toBe(0);
      linkProblems([claim({ links: [named] })], repo(files), {
        run: counting,
        runFor: (file) => file === "c.md",
      });
      expect(calls).toBe(1);
    });

    test("a test linked from two claims runs once", () => {
      let calls = 0;
      linkProblems(
        [claim({ links: [named] }), claim({ links: [named] })],
        repo(files),
        {
          run: () => {
            calls++;
            return good as never;
          },
        },
      );
      expect(calls).toBe(1);
    });
  });

  test("node:assert methods such as assert.match count as assertions", () => {
    expect(run(claim({ links: [link("node assert methods")] }))).toEqual([]);
  });

  test("a refusal test must mention the claimed code", () => {
    const named = "a missing policy is refused with IMPACT_POLICY_MISSING";
    expect(
      run(claim({ codes: ["IMPACT_POLICY_MISSING"], links: [link(named)] })),
    ).toEqual([]);
    const [problem] = run(
      claim({
        codes: ["OTHER_CODE"],
        links: [link(named)],
      }),
    );
    expect(problem).toContain("never mention OTHER_CODE");
    expect(
      run(
        claim({
          kind: "equivalence",
          codes: ["OTHER_CODE"],
          links: [link("compares with the baseline of the last release")],
        }),
      ),
    ).toEqual([]);
  });

  test("an equivalence test must compare with something older", () => {
    const kind = "equivalence" as const;
    expect(
      run(
        claim({
          kind,
          links: [link("compares with the baseline of the last release")],
        }),
      ),
    ).toEqual([]);
    expect(
      run(
        claim({
          kind,
          links: [link("sends the input without .kibi/impact-policy.json")],
        }),
      )[0],
    ).toContain("compares with nothing older");
  });

  test("a removal test must name the removed input when the sentence does", () => {
    const kind = "removal" as const;
    const name = "sends the input without .kibi/impact-policy.json";
    expect(
      run(
        claim({
          kind,
          removed: ".kibi/impact-policy.json",
          links: [link(name)],
        }),
      ),
    ).toEqual([]);
    expect(
      run(claim({ kind, removed: ".kibi/OTHER", links: [link(name)] }))[0],
    ).toContain("never name .kibi/OTHER");
    expect(run(claim({ kind, links: [link(name)] }))).toEqual([]);
  });

  test("a universality test must iterate the domain's registry", () => {
    const kind = "universality" as const;
    const looped = "covers kb_check through the CLI";
    expect(
      run(claim({ kind, domain: "operations", links: [link(looped)] })),
    ).toEqual([]);
    expect(run(claim({ kind, links: [link(looped)] }))).toEqual([]);
    const [problem] = run(
      claim({
        kind,
        domain: "operations",
        links: [link("covers a hand list")],
      }),
    );
    expect(problem).toContain("does not iterate a registry");
    expect(problem).toContain("OPERATION_CATALOG");
    expect(
      run(claim({ kind, domain: "hosts", links: [link(looped)] }))[0],
    ).toContain("HOST_ENV_KEYS");
    expect(
      run(claim({ kind, domain: "nope", links: [link(looped)] }))[0],
    ).toContain("does not iterate a registry");
    expect(
      run(claim({ kind, links: [link("covers a hand list")] }))[0],
    ).toContain("PACKAGE_CATALOG");
  });

  test("the host and operation registries of the host matrix and the generated registry count", () => {
    const hosts = claim({ kind: "universality", domain: "hosts" });
    expect(
      run({ ...hosts, links: [link("registry host claude through the CLI")] }),
    ).toEqual([]);
    const operations = claim({ kind: "universality", domain: "operations" });
    expect(
      run({
        ...operations,
        links: [link("registry operation kb_check through the CLI")],
      }),
    ).toEqual([]);
    expect(
      run({
        ...hosts,
        links: [link("registry operation kb_check through the CLI")],
      })[0],
    ).toContain("HOST_CAPABILITIES");
    expect(
      run({
        ...operations,
        links: [link("registry host claude through the CLI")],
      })[0],
    ).toContain("OPERATION_REGISTRY");
  });

  test("every link is judged on its own: one failing link fails the claim", () => {
    const good = link("a missing policy is refused with IMPACT_POLICY_MISSING");
    expect(
      run(claim({ codes: ["IMPACT_POLICY_MISSING"], links: [good] })),
    ).toEqual([]);
    const mixed = run(
      claim({
        codes: ["IMPACT_POLICY_MISSING"],
        links: [link("nope"), good],
      }),
    );
    expect(mixed).toHaveLength(1);
    expect(mixed[0]).toContain("nope");
    expect(run(claim({ links: [link("nope"), link("nope2")] }))).toHaveLength(
      2,
    );
  });

  test("a title declared by several tests in the file is refused", () => {
    const twice = repo({
      "t/dup.test.ts": `import { test, expect } from "bun:test";\ntest("shared title", () => { expect(1).toBe(1); });\ntest("shared title", () => { expect(2).toBe(2); });\n`,
    });
    const problems = linkProblems(
      [claim({ links: [{ path: "t/dup.test.ts", name: "shared title" }] })],
      twice,
    );
    expect(problems[0]).toContain("declares 2 tests with that title");
  });

  test("refusal codes in the title or comments, and registries or baseline words in comments, do not count", () => {
    const loopholes = repo({
      "t/loopholes.test.ts": `import { test, expect } from "bun:test";
test("refuses with ONLY_IN_TITLE", () => {
  // ONLY_IN_TITLE
  expect(1).toBe(1);
});
test("equivalence comment only", () => {
  // compares against baseline golden output
  expect(1).toBe(1);
});
test("universality comment only", () => {
  // HOST_CAPABILITIES OPERATION_CATALOG
  expect(1).toBe(1);
});
`,
    });
    expect(
      linkProblems(
        [
          claim({
            kind: "refusal",
            codes: ["ONLY_IN_TITLE"],
            links: [link("refuses with ONLY_IN_TITLE", "t/loopholes.test.ts")],
          }),
        ],
        loopholes,
      )[0],
    ).toContain("never mention ONLY_IN_TITLE");
    expect(
      linkProblems(
        [
          claim({
            kind: "equivalence",
            links: [link("equivalence comment only", "t/loopholes.test.ts")],
          }),
        ],
        loopholes,
      )[0],
    ).toContain("compares with nothing older");
    expect(
      linkProblems(
        [
          claim({
            kind: "universality",
            domain: "hosts",
            links: [link("universality comment only", "t/loopholes.test.ts")],
          }),
        ],
        loopholes,
      )[0],
    ).toContain("does not iterate a registry");
  });
});

describe("checkChangesetClaims", () => {
  const changeset = (body: string) => `${FRONT}**Title.** ${body}\n`;

  test("lists pending changesets without the README", () => {
    expect(
      pendingChangesetFiles(
        repo({
          ".changeset/b.md": "",
          ".changeset/README.md": "",
          ".changeset/a.md": "",
          ".changeset/c.json": "",
        }),
      ),
    ).toEqual(["a.md", "b.md"]);
  });

  test("a clean ledger, with a note for an unclassified keyword", () => {
    const report = checkChangesetClaims(
      repo({
        [T]: ROUTE_TEST,
        ".changeset/a.md": changeset(
          "A missing policy is refused with `IMPACT_POLICY_MISSING`. <!-- test: pkg/tests/route.test.ts::a missing policy is refused with IMPACT_POLICY_MISSING --> It no longer spawns git.",
        ),
        ".changeset/missing.md": "",
      }),
    );
    expect(report.problems).toEqual([]);
    expect(report.claims).toHaveLength(1);
    expect(report.notes).toHaveLength(1);
    expect(report.notes[0]).toContain("'no longer'");
  });

  test("an unlinked claim and a contradiction both fail", () => {
    const report = checkChangesetClaims(
      repo({
        ".changeset/a.md": changeset("It is refused with `FOO_BAR`."),
        ".changeset/b.md": changeset("It is accepted with `FOO_BAR`."),
      }),
    );
    expect(report.problems.some((p) => p.includes("has no test"))).toBe(true);
    expect(report.problems.some((p) => p.includes("contradict"))).toBe(true);
  });
});
