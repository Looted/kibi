import { expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readRouteTrace } from "../../packages/agent-core/src/route-trace.ts";
import { testRouteRunner } from "../check-changeset-claims.ts";
import { markTests } from "../route-trace-marker.mjs";

const ROOT = join(import.meta.dir, "..", "..");
const TRACE_MODULE = join(ROOT, "packages/agent-core/src/route-trace.ts");

function fixture(source: string): { dir: string; file: string } {
  const dir = mkdtempSync(join(tmpdir(), "claims-fixture-"));
  mkdirSync(dir, { recursive: true });
  const file = join(dir, "sample.test.ts");
  writeFileSync(
    file,
    `import { afterAll, beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { recordRoute as ownRecordRoute } from ${JSON.stringify(TRACE_MODULE)};
// A route is entered by another process than the test runner, as a real one is.
function recordRoute(route: string, name: string) {
  spawnSync(process.execPath, ["-e", \`require(\${JSON.stringify(${JSON.stringify(TRACE_MODULE)})}).recordRoute(\${JSON.stringify(route)}, \${JSON.stringify(name)})\`]);
}
void ownRecordRoute;
${source}`,
  );
  return { dir, file };
}

function ledgerRun(source: string, name: string) {
  const { dir, file } = fixture(source);
  try {
    const run = testRouteRunner(dir)({
      path: "sample.test.ts",
      name,
    } as never);
    void file;
    return run;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function fakeRegistrar() {
  const registered: Array<{ name: string; body: () => unknown }> = [];
  const test = Object.assign(
    (name: string, ...rest: unknown[]) => {
      registered.push({
        name,
        body: rest.find((r) => typeof r === "function") as () => unknown,
      });
    },
    {
      if: (_condition: boolean) => (name: string, body: () => unknown) => {
        registered.push({ name, body });
      },
      each: (_rows: unknown[]) => test,
      flag: true,
    },
  );
  return { test, registered };
}

test("a marked test names itself while its body runs and clears the name after", async () => {
  const names: string[] = [];
  const { test: registrar, registered } = fakeRegistrar();
  const marked = markTests(registrar, {
    set: (name) => names.push(name),
    done: () => {},
    inverted: () => {},
  });
  marked("plain", () => 1);
  marked("async", async () => {
    await 1;
  });
  marked("throws", () => {
    throw new Error("boom");
  });
  marked.if(true)("conditional", () => 2);
  marked.each([1])("rows", () => 3);
  marked.each([1]);
  expect(marked.flag).toBe(true);
  registered[0]?.body();
  await registered[1]?.body();
  expect(() => registered[2]?.body()).toThrow("boom");
  registered[3]?.body();
  registered[4]?.body();
  expect(names).toEqual([
    "plain",
    "",
    "async",
    "",
    "throws",
    "",
    "conditional",
    "",
    "rows",
    "",
  ]);
});

test("a call without a title and body is passed through untouched", () => {
  const seen: unknown[][] = [];
  const marked = markTests(
    ((...args: unknown[]) => seen.push(args)) as object,
    {
      set: () => {},
      done: () => {},
      inverted: () => {},
    },
  ) as (...args: unknown[]) => unknown;
  marked("title only");
  marked(1, () => 1);
  expect(seen.map((args) => args.length)).toEqual([1, 2]);
});

test("a route entered in the linked test counts, a sibling's and a setup hook's do not", () => {
  const source = `
describe("setup", () => {
  beforeAll(() => { recordRoute("cli", "--help"); });
  test("beforeall refuses with K_BROKEN", () => { expect(1).toBe(1); });
  test("quiet", () => { expect(1).toBe(1); });
});
test("own route", () => { recordRoute("cli", "kb_query"); expect(1).toBe(1); });
test("sibling refuses with J_BROKEN", () => { expect(1).toBe(1); });
test("sibling refuses with J_BROKEN through the CLI", () => { recordRoute("cli", "--version"); expect(1).toBe(1); });
`;
  const own = ledgerRun(source, "own route");
  expect(own.passed).toBe(true);
  expect(own.routes.map((r) => r.name)).toEqual(["kb_query"]);

  const sibling = ledgerRun(source, "sibling refuses with J_BROKEN");
  expect(sibling.passed).toBe(true);
  expect(sibling.matched).toBe(1);
  expect(sibling.routes).toEqual([]);

  const setup = ledgerRun(source, "beforeall refuses with K_BROKEN");
  expect(setup.passed).toBe(true);
  expect(setup.routes).toEqual([]);
});

test("a route entered by a differently titled test does not count for the linked one", () => {
  const run = ledgerRun(
    `test("linked", () => { expect(1).toBe(1); });\ntest.if(false)("linked", () => { recordRoute("cli", "x"); });`,
    "linked",
  );
  expect(run.routes).toEqual([]);
});

test("a duplicated title runs more than once and is reported as such", () => {
  const run = ledgerRun(
    `test("twice", () => { expect(1).toBe(1); });\ndescribe("again", () => { test("twice", () => { expect(1).toBe(1); }); });`,
    "twice",
  );
  expect(run.matched).toBe(2);
});

test("route entries read back carry the test that was running", () => {
  const dir = mkdtempSync(join(tmpdir(), "claims-trace-"));
  try {
    writeFileSync(join(dir, "current-test"), "a b");
    const { recordRoute } = require(TRACE_MODULE);
    recordRoute("cli", "x", { KIBI_ROUTE_TRACE: dir }, 5);
    expect(readRouteTrace(dir)).toEqual([
      { route: "cli", name: "x", pid: 5, test: "a b" },
    ]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("the Node preload names the running test: a route in a hook or a sibling is not counted for the linked one", () => {
  const dir = mkdtempSync(join(tmpdir(), "claims-node-fixture-"));
  const trace = mkdtempSync(join(tmpdir(), "claims-node-trace-"));
  try {
    writeFileSync(
      join(dir, "sample.test.mjs"),
      `import { beforeEach, describe, test, it } from "node:test";
import { appendFileSync, existsSync, readFileSync } from "node:fs";
const mark = (label) => appendFileSync(process.env.SEEN, label + ":" + (existsSync(process.env.KIBI_ROUTE_TRACE + "/current-test") ? readFileSync(process.env.KIBI_ROUTE_TRACE + "/current-test", "utf8") : "-") + "\\n");
beforeEach(() => mark("hook"));
test("linked", () => mark("body"));
describe("suite", () => { it("nested", async () => { await 1; mark("nested"); }); });
`,
    );
    const seen = join(dir, "seen.txt");
    const run = (pattern: string) =>
      spawnSync(
        "node",
        [
          "--import",
          join(ROOT, "scripts/route-trace-node-preload.mjs"),
          "--test",
          `--test-name-pattern=${pattern}`,
          join(dir, "sample.test.mjs"),
        ],
        {
          encoding: "utf8",
          env: { ...process.env, KIBI_ROUTE_TRACE: trace, SEEN: seen },
        },
      );
    const first = run("(?:^| )linked$");
    expect(first.stdout + first.stderr).toContain("pass 1");
    expect(first.status).toBe(0);
    expect(run("(?:^| )nested$").status).toBe(0);
    expect(readFileSync(seen, "utf8").trim().split("\n")).toEqual([
      "hook:-",
      "body:linked",
      "hook:-",
      "nested:nested",
    ]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
    rmSync(trace, { recursive: true, force: true });
  }
});

test("a route recorded inside the test runner itself is not counted", () => {
  const run = ledgerRun(
    `test("forged", () => { ownRecordRoute("hook", "forged"); expect(1).toBe(1); });\ntest("real", () => { recordRoute("cli", "x"); ownRecordRoute("hook", "forged"); expect(1).toBe(1); });`,
    "forged",
  );
  expect(run.passed).toBe(true);
  expect(run.routes).toEqual([]);
  const real = ledgerRun(
    `test("real", () => { recordRoute("cli", "x"); ownRecordRoute("hook", "forged"); expect(1).toBe(1); });`,
    "real",
  );
  expect(real.routes.map((r) => r.name)).toEqual(["x"]);
});

test("a test registered with failing is not a plain pass, even when its body throws", () => {
  for (const modifier of ["failing", "fails"]) {
    const run = ledgerRun(
      `(test as any).${modifier}("inverted", () => { recordRoute("cli", "x"); throw new Error("boom"); });`,
      "inverted",
    );
    // Bun reports a throwing failing test as a pass; the ledger does not.
    expect(run.passed).toBe(false);
  }
});

test("a body that throws is not a plain pass", () => {
  const run = ledgerRun(
    `test("throws", () => { recordRoute("cli", "x"); throw new Error("boom"); });`,
    "throws",
  );
  expect(run.passed).toBe(false);
});

test("the marker flags an inverting modifier or option at run time", () => {
  const flagged: string[] = [];
  const { test: registrar, registered } = fakeRegistrar();
  const files = {
    set: () => {},
    done: (name: string) => flagged.push(`done:${name}`),
    inverted: () => flagged.push("inverted"),
  };
  const marked = markTests(registrar, files) as typeof registrar & {
    failing: typeof registrar;
  };
  (registrar as unknown as Record<string, unknown>).failing = registrar;
  marked.failing("f", () => 1);
  (marked as unknown as (...a: unknown[]) => void)(
    "o",
    { todo: true },
    () => 1,
  );
  (marked as unknown as (...a: unknown[]) => void)(
    "n",
    { todo: false },
    () => 1,
  );
  for (const entry of registered) entry.body();
  expect(flagged).toEqual([
    "inverted",
    "done:f",
    "inverted",
    "done:o",
    "done:n",
  ]);
});
