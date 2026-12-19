import { describe, expect, test } from "bun:test";
import {
  CLAIM_DOMAINS,
  type Claim,
  checkChangesetClaims,
  classifySentence,
  contradictionProblems,
  extractClaims,
  findTest,
  helperSource,
  importedNames,
  linkProblems,
  pendingChangesetFiles,
  reachesRoute,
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

const PARITY_TEST = `import { test, expect } from "bun:test";
import { runCliJsonRoute } from "./parity.js";
test("parity route", async () => {
  expect((await runCliJsonRoute(root, "x", {})).exitCode).toBe(1);
});
`;

const PACKED_TEST = `import assert from "node:assert";
import { kibi } from "./helpers.js";
it("packed route", async () => {
  assert.strictEqual((await kibi(sandbox, ["sync"])).exitCode, 1);
});
`;

const PACKED_MCP_TEST = `import assert from "node:assert";
import { startMcpStdioServer } from "./helpers.js";
it("packed mcp route", async () => {
  const server = await startMcpStdioServer({ command: "node" });
  assert.ok(server);
});
`;

const HELPER_TEST = `import { test, expect } from "bun:test";
import { openBundleSession } from "./drivers.js";

const MESSAGE = "needs a hook-runner";

function inner(x: number) {
  return x + 1;
}

async function turnWith(host: string) {
  const session = await openBundleSession(host);
  return inner(session.length);
}

const viaArrow = async (host: string) => {
  return turnWith(host);
};

export async function unrelated() {
  return 1;
}

test("table only", () => {
  expect(MESSAGE).toContain("hook-runner");
  expect(inner(1)).toBe(2);
});

test("reaches the route through two helpers", async () => {
  expect(await viaArrow("claude")).toBeDefined();
});

test("calls a helper that is not defined here", () => {
  expect(imported(1)).toBe(2);
});

test.if(process.platform !== "none")("a conditional title", async () => {
  expect(await turnWith("claude")).toBeDefined();
});

test.if(false)("a conditional title that never runs", async () => {
  expect(await turnWith("claude")).toBeDefined();
});

test("a plain title next to a conditional one", async () => {
  expect(await turnWith("claude")).toBeDefined();
});
`;

const WORKSPACE_TEST = `import { test, expect } from "bun:test";
import { createConsumerWorkspace } from "./workspace.js";
let workspace: ReturnType<typeof createConsumerWorkspace>;
workspace = createConsumerWorkspace("x");
test("through a workspace variable", () => {
  const run = workspace.kibi(["check"]);
  expect(run.status).toBe(1);
});
`;

const NOISE_TEST = `import { test, expect } from "bun:test";
import { spawnSync } from "node:child_process";
import { openBundleSession as open2 } from "./drivers.js";
import { createConsumerWorkspace } from "./workspace.js";

const CODES = ["MANIFEST_BROKEN"];

test("a comment", () => {
  // Driven through spawnSync( elsewhere.
  /* and through open2( too */
  expect(CODES).toContain("MANIFEST_BROKEN");
});

test("a local object", () => {
  const open = { stop: () => "LOCK_BROKEN" };
  expect(open.stop()).toContain("LOCK_BROKEN");
});

test("a string argument", () => {
  expect(["INDEX_BROKEN"], "never calls spawnSync(").toContain("INDEX_BROKEN");
});

test("an unbound receiver with a template", () => {
  const stop = \`not a call to spawnSync(\`;
  expect(client.stop(stop)).toBeDefined();
});

test("a real spawn, imported", () => {
  const run = spawnSync("kibi", ["sync"]);
  expect(run.status).toBe(1);
});

test("a real call through an alias", () => {
  expect(open2("claude")).toBeDefined(); // 'quoted' // text
});

test("a global Bun spawn", () => {
  expect(Bun.spawnSync(["kibi"]).exitCode).toBe(1);
});

test("a receiver bound to a helper's result", async () => {
  const session = await createConsumerWorkspace("x");
  expect(session.json(["x"])).toBeDefined();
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
  });
});

describe("importedNames", () => {
  test("reads import clauses and destructured requires with their modules", () => {
    const names = importedNames(
      [
        'import def, { a, b as c, type T } from "./m.js";',
        'import * as ns from "node:child_process";',
        'import type { U } from "./types";',
        'const { spawn, exec: run } = require("child_process");',
        'import "./side-effect";',
      ].join("\n"),
    );
    expect(names.get("a")).toBe("./m.js\u0000a");
    expect(names.get("c")).toBe("./m.js\u0000b");
    expect(names.get("T")).toBe("./m.js\u0000T");
    expect(names.get("ns")).toBe("node:child_process\u0000*");
    expect(names.get("run")).toBe("child_process\u0000exec");
    expect(names.has("def")).toBe(true);
    expect(names.has("b")).toBe(false);
  });
});

describe("reachesRoute", () => {
  const src =
    'import { spawnSync as run, nothing } from "node:child_process";\nimport { kibi } from "./h";\nconst $ws = kibi();\n';
  test("a child_process call, a route helper, or a bound receiver", () => {
    expect(reachesRoute(src, "run('x')")).toBe(true);
    expect(reachesRoute(src, "nothing('x')")).toBe(false);
    expect(reachesRoute(src, "kibi(sandbox)")).toBe(true);
    expect(reachesRoute(src, "$ws.json([])")).toBe(true);
    expect(reachesRoute(src, "other.json([])")).toBe(false);
    expect(reachesRoute(src, "// run('x')")).toBe(false);
  });
});

describe("helperSource", () => {
  test("follows same-file definitions through their calls, once each", () => {
    const text = helperSource(
      HELPER_TEST,
      "const x = await viaArrow(1); viaArrow(2); other.method(3); imported(4);",
    );
    expect(text).toContain("function turnWith");
    expect(text).toContain("const viaArrow");
    expect(text).toContain("function inner");
    expect(text).not.toContain("function unrelated");
    expect(helperSource(HELPER_TEST, "nothing(1)")).toBe("");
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
});

describe("linkProblems", () => {
  const files = {
    [T]: ROUTE_TEST,
    "pkg/tests/inner.test.ts": INNER_TEST,
    "pkg/tests/parity.test.ts": PARITY_TEST,
    "pkg/tests/packed.test.ts": PACKED_TEST,
    "pkg/tests/packed-mcp.test.ts": PACKED_MCP_TEST,
    "pkg/tests/helper.test.ts": HELPER_TEST,
    "pkg/tests/workspace.test.ts": WORKSPACE_TEST,
    "pkg/tests/noise.test.ts": NOISE_TEST,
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
  });

  test("a test with no assertion, or that never reaches a public route", () => {
    expect(run(claim({ links: [link("no assertion")] }))[0]).toContain(
      "asserts nothing",
    );
    expect(
      run(claim({ links: [link("inner", "pkg/tests/inner.test.ts")] }))[0],
    ).toContain("never reaches a public route");
  });

  test("route evidence is read from the test and its helpers, not from the file", () => {
    const H = "pkg/tests/helper.test.ts";
    // The file names a hook runner in a string, but this test never runs one.
    expect(run(claim({ links: [link("table only", H)] }))[0]).toContain(
      "never reaches a public route",
    );
    expect(
      run(
        claim({ links: [link("calls a helper that is not defined here", H)] }),
      )[0],
    ).toContain("never reaches a public route");
    expect(
      run(claim({ links: [link("reaches the route through two helpers", H)] })),
    ).toEqual([]);
    expect(
      run(
        claim({
          links: [
            link("through a workspace variable", "pkg/tests/workspace.test.ts"),
          ],
        }),
      ),
    ).toEqual([]);
  });

  test("a comment, a string or a local object named like a driver is no evidence", () => {
    const N = "pkg/tests/noise.test.ts";
    for (const name of [
      "a comment",
      "a local object",
      "a string argument",
      "an unbound receiver with a template",
    ]) {
      expect(run(claim({ links: [link(name, N)] }))[0]).toContain(
        "never reaches a public route",
      );
    }
    for (const name of [
      "a real spawn, imported",
      "a real call through an alias",
      "a global Bun spawn",
      "a receiver bound to a helper's result",
    ]) {
      expect(run(claim({ links: [link(name, N)] }))).toEqual([]);
    }
  });

  test("a test.if(cond)(title) test is found, and one that never runs is not evidence", () => {
    const H = "pkg/tests/helper.test.ts";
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

  test("the packed e2e helpers count as public routes", () => {
    expect(
      run(claim({ links: [link("packed route", "pkg/tests/packed.test.ts")] })),
    ).toEqual([]);
    expect(
      run(
        claim({
          links: [link("packed mcp route", "pkg/tests/packed-mcp.test.ts")],
        }),
      ),
    ).toEqual([]);
  });

  test("node:assert methods such as assert.match count as assertions", () => {
    expect(run(claim({ links: [link("node assert methods")] }))).toEqual([]);
  });

  test("the parity runners count as public routes", () => {
    expect(
      run(claim({ links: [link("parity route", "pkg/tests/parity.test.ts")] })),
    ).toEqual([]);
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

  test("one passing link among several is enough; none passing reports each", () => {
    const good = link("a missing policy is refused with IMPACT_POLICY_MISSING");
    expect(
      run(
        claim({
          codes: ["IMPACT_POLICY_MISSING"],
          links: [link("nope"), good],
        }),
      ),
    ).toEqual([]);
    expect(run(claim({ links: [link("nope"), link("nope2")] }))).toHaveLength(
      2,
    );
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
