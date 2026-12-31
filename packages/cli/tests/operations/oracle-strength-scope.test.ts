import { describe, expect, test } from "bun:test";
import path from "node:path";
import { analyzeTestOracleStrength } from "../../src/operations/proof/test-oracle-strength.js";

const repoRoot = path.resolve(import.meta.dir, "../../../..");

const findings = (source: string) =>
  analyzeTestOracleStrength(source, {
    testFile: "tests/a.test.ts",
    workspaceRoot: repoRoot,
  }).findings.map((f) => `${f.kind} ${f.testTitle}`);

const zero = (title: string) => [`zero_assertions ${title}`];
const conditional = ["unguarded_conditional_assertion t"];

describe("a helper is the one its name means where it is called", () => {
  test("a nearer declaration hides a helper of the same name", () => {
    expect(
      findings(`
        function check(x) { expect(x).toBe(1); }
        describe("d", () => {
          const check = (x) => x;
          test("shadowed", () => check(1));
        });
      `),
    ).toEqual(zero("shadowed"));
  });

  test("a later helper elsewhere does not take over an earlier one's name", () => {
    expect(
      findings(`
        describe("d", () => {
          const check = (x) => expect(x).toBe(1);
          test("first", () => check(1));
        });
        describe("e", () => {
          const check = (x) => x;
          test("second", () => check(1));
        });
      `),
    ).toEqual(zero("second"));
  });

  test.each([
    ["a parameter", `const run = (check) => test("t", () => check(1));`],
    [
      "a destructured name",
      `test("t", () => { const { check } = api; check(1); });`,
    ],
    [
      "a loop variable",
      `test("t", () => { for (const check of checks) check(1); });`,
    ],
    [
      "an index loop",
      `test("t", () => { for (let check = 0; ; ) check(1); });`,
    ],
    [
      "a caught value",
      `test("t", () => { try { go(); } catch (check) { check(1); } });`,
    ],
    ["a class", `test("t", () => { class check {} check(1); });`],
  ])("%s hides it", (_name, body) => {
    expect(
      findings(`function check(x) { expect(x).toBe(1); } ${body}`),
    ).toEqual(zero("t"));
  });

  test("a loop that declares nothing hides nothing", () => {
    expect(
      findings(`
        function check(x) { expect(x).toBe(1); }
        test("in", () => { for (key in rows) check(key); });
        test("index", () => { for (i = 0; ; ) check(i); });
      `),
    ).toEqual([]);
  });

  test.each(["check", "{ check }", "* as check"])(
    "an import of %s is not a helper declared elsewhere",
    (clause) => {
      expect(
        findings(`
          import ${clause} from "./check";
          function other() { const check = () => expect(1).toBe(x); }
          test("t", () => check(1));
        `),
      ).toEqual(zero("t"));
    },
  );

  test("a helper declared in an enclosing function, case or itself is read", () => {
    expect(
      findings(`
        describe("d", () => {
          const check = () => expect(a).toBe(1);
          test("closure", () => check());
        });
        switch (kind) {
          case 1: {
            function inCase() { expect(a).toBe(1); }
            test("case", () => inCase());
          }
        }
        test("named", function again() { if (a) { again(); } expect(a).toBe(1); });
      `),
    ).toEqual([]);
  });
});

describe("a call through an object literal is followed to its functions", () => {
  const table = `
    function named(x) { expect(x).toBe(1); }
    const checks = {
      arrow: (x) => expect(x).toBe(2),
      method(x) { expect(x).toBe(3); },
      named,
      alias: named,
      "quoted-key": named,
      silent: () => 1,
      nested: { deep: (x) => expect(x).toBe(4) },
    } as const;
  `;

  test.each([
    "checks.arrow(1)",
    "checks.method(1)",
    "checks.named(1)",
    "checks.alias(1)",
    'checks["quoted-key"](1)',
    "checks.nested.deep(1)",
    "checks[kind](1)",
    "Object.freeze({ a: named })[kind](1)",
    "({ a: named } satisfies T)!.a(1)",
    "const run = checks.arrow; run(1)",
    "[1].forEach(checks.named); const run = checks[kind]; run(1)",
  ])("%s asserts", (call) => {
    expect(findings(`${table} test("t", () => { ${call}; });`)).toEqual([]);
  });

  test.each([
    "checks.missing(1)",
    "checks.silent(1)",
    "other.arrow(1)",
    "({ a: imported, ...more })[kind](1)",
    "({})[kind](1)",
    "({ [a]: named }).a(1)",
    "({ checks }).checks.nested.deep(1)",
    "freeze({ a: named })[kind](1)",
    "loop.a(1)",
    "self(1)",
  ])("%s does not", (call) => {
    expect(
      findings(`
        ${table}
        const loop = loop;
        const self = self;
        test("t", () => { ${call}; });
      `),
    ).toEqual(zero("t"));
  });
});

describe("a promise that resolves only after asserting is not conditional", () => {
  const promise = (body: string, how = "return") =>
    `test("t", () => { ${how} new Promise((resolve, reject) => { ${body} }); });`;
  const guarded = `
    child.on("data", (data) => {
      if (data.ok) {
        stop().finally(() => { expect(data.id).toBe(1); resolve(); });
      }
    });
    child.on("close", () => { if (!seen) reject(new Error("silent")); });
  `;

  test("the other outcome rejects or times out", () => {
    expect(findings(promise(guarded))).toEqual([]);
    expect(findings(promise(guarded, "await"))).toEqual([]);
    expect(
      findings(
        `test("t", () => new Promise(function (done) { if (x) { expect(x).toBe(1); done(); } }));`,
      ),
    ).toEqual([]);
  });

  test.each([
    [
      "resolved without asserting",
      `${guarded} child.on("exit", () => resolve());`,
    ],
    ["resolve handed on", `${guarded} child.on("exit", resolve);`],
    ["resolved before asserting", "if (x) { resolve(); expect(x).toBe(1); }"],
    ["never resolved", "if (x) { expect(x).toBe(1); }"],
    ["a silent path to resolve", "if (x) expect(x).toBe(1); resolve();"],
  ])("%s", (_name, body) => {
    expect(findings(promise(body))).toEqual(conditional);
  });

  test("a promise the test does not wait for proves nothing", () => {
    expect(findings(promise(guarded, "keep ="))).toEqual(conditional);
    expect(findings(promise(guarded, "return old ??"))).toEqual(conditional);
  });
});

describe("two ifs whose conditions cover each other assert on every path", () => {
  const body = (source: string) => findings(`test("t", () => { ${source} });`);

  test.each([
    ["ok", "!ok"],
    ["!ok", "ok"],
    ["!(a.b > 1)", "a.b > 1"],
    ["kind === 'a'", "kind !== 'a'"],
    ["kind != 1", "kind == 1"],
  ])("%s then %s", (first, second) => {
    expect(
      body(
        `if (${first}) expect(x).toBe(1); if (${second}) { expect(y).toBe(2); }`,
      ),
    ).toEqual([]);
  });

  test.each([
    [
      "unrelated conditions",
      "if (a) expect(x).toBe(1); if (b) expect(y).toBe(2);",
    ],
    [
      "different comparisons",
      "if (a > 1) expect(x).toBe(1); if (a < 1) expect(y).toBe(2);",
    ],
    [
      "a condition that calls",
      "if (next()) expect(x).toBe(1); if (!next()) expect(y).toBe(2);",
    ],
    ["a silent half", "if (a) expect(x).toBe(1); if (!a) log();"],
    [
      "a statement between them",
      "if (a) expect(x).toBe(1); a = false; if (!a) expect(y).toBe(2);",
    ],
    [
      "a flag the first half sets",
      "if (a.on) { a.on = false; expect(x).toBe(1); } if (!a.on) expect(y).toBe(2);",
    ],
  ])("%s is still conditional", (_name, source) => {
    expect(body(source)).toEqual(conditional);
  });
});

describe("a finding names the test by what its title says", () => {
  const titles = (source: string) =>
    findings(source).map((f) => f.replace("zero_assertions ", ""));

  test("reads a constant, a joined title and each row of a loop", () => {
    expect(
      titles(`
        const title = "saves the file";
        test(title, () => {});
        test(title + " twice", () => {});
        test(\`\${title} for \${user}\`, () => {});
        for (const name of ["a", "b"]) test(name, () => {});
        for (const [id, name] of [["1", "first"], ["2", "second"], other] as const) {
          test(name, () => {});
          test(\`row \${name}\`, () => {});
        }
      `),
    ).toEqual([
      "saves the file",
      "saves the file twice",
      "saves the file for ${user}",
      "a | b",
      "first | second",
      "row ${name}",
    ]);
  });

  test("says a title is dynamic when nothing of it can be read", () => {
    expect(
      titles(`
        let later = "x";
        test(later, () => {});
        const self = self;
        test(self, () => {});
        test(a + b, () => {});
        test(name(), () => {});
        for (const row of rows) test(row, () => {});
        for (const { id } of [{ id: "x" }]) test(id, () => {});
        for (entry of rows) test(entry, () => {});
      `),
    ).toEqual(Array(7).fill("<dynamic title>"));
  });
});

describe("a script that only calls its own helpers declares no test", () => {
  test("does not take a local function for a test declaration", () => {
    const report = analyzeTestOracleStrength(
      `function stage(file, edit) { edit(file); } stage("README.md", (text) => text);`,
      { testFile: "tests/a.e2e.ts", workspaceRoot: repoRoot },
    );
    expect(report.findings).toEqual([]);
  });

  test.each([
    [
      "hands its callback to an imported function",
      `import { myTest } from "./harness";
       function scenario(t, fn) { myTest(t, fn); }`,
    ],
    [
      "calls its callback inside one it hands on",
      `import { myTest } from "./harness";
       const scenario = (t, fn) => myTest(t, () => fn());`,
    ],
    [
      "hands its arguments on through another local function",
      `import { myTest } from "./harness";
       function inner(...args) { myTest(...args); }
       function scenario(t, fn) { inner(t, fn); }`,
    ],
    [
      "hands on a method of its callback",
      `import { myTest } from "./harness";
       function scenario(t, fn) { myTest(t, fn.bind(null)); }`,
    ],
    [
      "hands its callback to a method of an import",
      `import { harness } from "./harness";
       function scenario(t, fn) { harness.add(t, fn); }`,
    ],
  ])("still reports a file whose local wrapper %s", (_, wrapper) => {
    expect(
      findings(`${wrapper}
        scenario("does x", () => { doX(); });`),
    ).toEqual(["no_test_read undefined"]);
  });

  test("judges the body a local wrapper passes to test", () => {
    const source = (body: string) => `
      function scenario(name, run) { test(name, run); }
      scenario("does x", () => { ${body} });`;
    expect(findings(source("doX();"))).toEqual(zero("does x"));
    expect(findings(source("expect(doX()).toBe(1);"))).toEqual([]);
  });

  test("judges a named body a local wrapper passes to test", () => {
    const source = (body: string) => `
      function scenario(name, run) { test(name, run); }
      function check() { ${body} }
      scenario("does x", check);`;
    expect(findings(source("doX();"))).toEqual(zero("does x"));
    expect(findings(source("expect(doX()).toBe(1);"))).toEqual([]);
  });

  test("judges no body it cannot read from a wrapper's call", () => {
    expect(
      findings(`function scenario(name, run) { test(name, run); }
        scenario("does x", makeBody());`),
    ).toEqual([]);
  });

  test("judges the callback a wrapper builds around the one it is given", () => {
    expect(
      findings(`function scenario(name, run) { test(name, () => run()); }
        scenario("does x", () => { doX(); });`),
    ).toEqual(zero("<dynamic title>"));
  });

  test.each([
    ["takes no parameter for it", "function run(t) { write(t); }"],
    ["destructures it", "function run(t, { fn }) { write(t, fn); }"],
    ["only calls it", "function run(t, fn) { fn(); }"],
    ["calls it for an argument", "function run(t, fn) { write(t, fn()); }"],
    [
      "hands it to a local function that only calls it",
      `function call(fn) { fn(); }
       function run(t, fn) { call(fn); }`,
    ],
    ["calls itself", "function run(t, fn) { run(t, fn); }"],
  ])("does not take a local function that %s for one", (_, helper) => {
    expect(findings(`${helper} run("does x", () => { doX(); });`)).toEqual([]);
  });
});
